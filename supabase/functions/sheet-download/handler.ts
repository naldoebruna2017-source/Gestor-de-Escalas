/**
 * Lógica da Edge Function `sheet-download` — baixa uma planilha do Google
 * Sheets (compartilhada como "qualquer pessoa com o link") para a importação
 * de escalas.
 *
 * Por que no servidor: o navegador não consegue baixar a exportação do Google
 * diretamente (CORS). Para que a função não sirva de proxy genérico (SSRF), o
 * endereço baixado NUNCA é o recebido: extraímos apenas o identificador da
 * planilha e montamos a URL de exportação. Redirecionamentos são seguidos
 * manualmente e só para hosts do Google; o tamanho é limitado e o conteúdo
 * precisa ser um .xlsx (ZIP).
 *
 * Este módulo não depende do runtime Deno nem do SDK do Supabase (injeção de
 * dependências), para ser testado com Vitest.
 *
 * Requisição (POST JSON): { url: string }
 * Resposta 200: bytes do .xlsx (application/octet-stream).
 * Autorização: administradores e gerentes ativos (verificado no banco).
 */

export type CallerProfile = { role: 'admin' | 'manager' | 'employee'; isActive: boolean }

export interface SheetDownloadDeps {
  /** Valida o JWT e devolve o perfil do chamador lido no banco (ou null). */
  getCallerProfile(accessToken: string): Promise<CallerProfile | null>
  /** fetch injetável (testes). */
  fetch(input: string, init: RequestInit): Promise<Response>
  logError?(message: string, error: unknown): void
}

export type HandlerOptions = {
  /** Origens permitidas para CORS. Vazio = qualquer origem (a autenticação continua obrigatória). */
  allowedOrigins?: string[]
  /** Limite do arquivo baixado, em bytes. */
  maxBytes?: number
  /** Tempo máximo do download, em ms. */
  timeoutMs?: number
}

export const DEFAULT_MAX_BYTES = 10 * 1024 * 1024
const DEFAULT_TIMEOUT_MS = 20_000
const MAX_REDIRECTS = 5
const ID_RE = /^[A-Za-z0-9_-]{20,200}$/

export type SheetLink = { kind: 'document' | 'published'; id: string }

/**
 * Extrai o identificador de um link do Google Sheets. Aceita:
 *  - https://docs.google.com/spreadsheets/d/<ID>/edit?...#gid=0
 *  - https://docs.google.com/spreadsheets/d/e/<ID>/pubhtml (publicado na web)
 */
export function parseSheetLink(raw: unknown): SheetLink | null {
  if (typeof raw !== 'string' || raw.length > 2048) return null
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com') return null
  if (url.username || url.password || (url.port && url.port !== '443')) return null

  const parts = url.pathname.split('/').filter(Boolean)
  // Links de contas Google Workspace podem ter o prefixo /a/<domínio>/.
  if (parts[0] === 'a' && parts.length > 2) parts.splice(0, 2)
  if (parts[0] !== 'spreadsheets' || parts[1] !== 'd') return null

  if (parts[2] === 'e') {
    const id = parts[3] ?? ''
    return ID_RE.test(id) ? { kind: 'published', id } : null
  }
  const id = parts[2] ?? ''
  return ID_RE.test(id) ? { kind: 'document', id } : null
}

export function exportUrl(link: SheetLink): string {
  return link.kind === 'published'
    ? `https://docs.google.com/spreadsheets/d/e/${link.id}/pub?output=xlsx`
    : `https://docs.google.com/spreadsheets/d/${link.id}/export?format=xlsx`
}

/** Hosts para os quais o download pode ser redirecionado. */
export function isAllowedDownloadHost(hostname: string): boolean {
  return hostname === 'docs.google.com' || hostname.endsWith('.googleusercontent.com')
}

// -----------------------------------------------------------------------------
// HTTP
// -----------------------------------------------------------------------------

function corsHeaders(request: Request, options: HandlerOptions): Record<string, string> {
  const allowed = options.allowedOrigins ?? []
  const origin = request.headers.get('Origin')
  let allowOrigin = '*'
  if (allowed.length > 0) {
    allowOrigin = origin && allowed.includes(origin) ? origin : (allowed[0] as string)
  }
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

function json(status: number, body: unknown, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
  })
}

class DownloadError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const NOT_SHARED = new DownloadError(
  403,
  'not_shared',
  'A planilha não está acessível. No Google Sheets, use Compartilhar → "Qualquer pessoa com o link" (leitor) e tente novamente.',
)

async function readLimited(response: Response, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(response.headers.get('Content-Length') ?? '0')
  if (declared > maxBytes) throw tooLarge(maxBytes)
  if (!response.body) return new Uint8Array(new ArrayBuffer(0))

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw tooLarge(maxBytes)
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(new ArrayBuffer(total))
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

function tooLarge(maxBytes: number): DownloadError {
  return new DownloadError(
    413,
    'too_large',
    `A planilha excede o limite de ${Math.round(maxBytes / 1024 / 1024)} MB.`,
  )
}

/** Arquivos .xlsx são pacotes ZIP: começam com "PK\x03\x04". */
function isZip(bytes: Uint8Array): boolean {
  return (
    bytes.length > 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  )
}

export function createSheetDownloadHandler(deps: SheetDownloadDeps, options: HandlerOptions = {}) {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  async function download(link: SheetLink): Promise<Uint8Array<ArrayBuffer>> {
    const signal = AbortSignal.timeout(timeoutMs)
    let target = exportUrl(link)

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const response = await deps.fetch(target, {
        method: 'GET',
        redirect: 'manual',
        signal,
        headers: { Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
      })

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('Location')
        await response.body?.cancel()
        if (!location) throw NOT_SHARED
        const next = new URL(location, target)
        // Redirecionar para fora do Google (ex.: tela de login) = sem acesso público.
        if (next.protocol !== 'https:' || !isAllowedDownloadHost(next.hostname)) throw NOT_SHARED
        target = next.toString()
        continue
      }

      if (response.status === 404) {
        await response.body?.cancel()
        throw new DownloadError(404, 'not_found', 'Planilha não encontrada. Confira o link.')
      }
      if (response.status === 401 || response.status === 403) {
        await response.body?.cancel()
        throw NOT_SHARED
      }
      if (!response.ok) {
        await response.body?.cancel()
        throw new DownloadError(
          502,
          'upstream_error',
          'O Google Sheets não respondeu como esperado. Tente novamente.',
        )
      }

      const bytes = await readLimited(response, maxBytes)
      // Sem acesso público o Google devolve uma página HTML, não o arquivo.
      if (!isZip(bytes)) throw NOT_SHARED
      return bytes
    }
    throw new DownloadError(
      502,
      'too_many_redirects',
      'Redirecionamentos demais ao baixar a planilha.',
    )
  }

  return async function handle(request: Request): Promise<Response> {
    const headers = corsHeaders(request, options)
    const fail = (status: number, code: string, error: string) =>
      json(status, { error, code }, headers)

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Método não permitido.')

    // 1. Autenticação
    const authorization = request.headers.get('Authorization') ?? ''
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
    if (!token) return fail(401, 'unauthorized', 'Autenticação necessária.')

    // 2. Autorização (sempre consultada no banco)
    let profile: CallerProfile | null
    try {
      profile = await deps.getCallerProfile(token)
    } catch (error) {
      deps.logError?.('getCallerProfile', error)
      return fail(500, 'internal_error', 'Não foi possível verificar suas permissões.')
    }
    if (!profile) return fail(401, 'unauthorized', 'Sessão inválida ou expirada.')
    if (!profile.isActive || (profile.role !== 'admin' && profile.role !== 'manager')) {
      return fail(403, 'forbidden', 'Somente a gestão pode importar escalas.')
    }

    // 3. Validação de entrada
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return fail(400, 'invalid_json', 'Corpo da requisição inválido.')
    }
    const link = parseSheetLink((body as { url?: unknown } | null)?.url)
    if (!link) {
      return fail(
        400,
        'invalid_link',
        'Link inválido. Use o link de uma planilha do Google Sheets (docs.google.com/spreadsheets/…).',
      )
    }

    // 4. Download
    try {
      const bytes = await download(link)
      return new Response(bytes, {
        status: 200,
        headers: {
          ...headers,
          'Content-Type': 'application/octet-stream',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    } catch (error) {
      if (error instanceof DownloadError) return fail(error.status, error.code, error.message)
      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        return fail(504, 'timeout', 'O download da planilha demorou demais. Tente novamente.')
      }
      deps.logError?.('download', error)
      return fail(502, 'upstream_error', 'Não foi possível baixar a planilha. Tente novamente.')
    }
  }
}
