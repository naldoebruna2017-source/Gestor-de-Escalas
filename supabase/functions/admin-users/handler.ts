/**
 * Lógica da Edge Function `admin-users` — gestão de contas pelo administrador.
 *
 * Este módulo não depende do runtime Deno nem do SDK do Supabase: todas as
 * operações privilegiadas chegam por injeção (`AdminUsersDeps`). Isso permite
 * testá-lo com Vitest e mantém a `service_role` confinada em `index.ts`.
 *
 * Ações (POST JSON):
 *   { action: 'create', mode: 'invite' | 'password', email, fullName, role,
 *     employeeId?, temporaryPassword? }
 *   { action: 'set-temporary-password', userId, temporaryPassword }
 *
 * Autorização: somente administradores ativos (verificado no banco a cada chamada).
 */

export type AppRole = 'admin' | 'manager' | 'employee'

export type CreateUserResult =
  { ok: true; userId: string } | { ok: false; reason: 'already_exists' | 'error'; message: string }

export type EmployeeLinkInfo = {
  exists: boolean
  archived: boolean
  profileId: string | null
}

export interface AdminUsersDeps {
  /** Valida o JWT do chamador no Auth e devolve o id do usuário (ou null). */
  getCallerId(accessToken: string): Promise<string | null>
  /** Verifica no banco se o usuário é administrador ativo. */
  isActiveAdmin(userId: string): Promise<boolean>
  getEmployeeLink(employeeId: string): Promise<EmployeeLinkInfo>
  inviteUser(email: string, fullName: string): Promise<CreateUserResult>
  createUserWithPassword(
    email: string,
    fullName: string,
    password: string,
  ): Promise<CreateUserResult>
  updateProfile(
    userId: string,
    patch: { role?: AppRole; fullName?: string; mustChangePassword?: boolean },
  ): Promise<void>
  linkEmployee(employeeId: string, userId: string): Promise<void>
  deleteUser(userId: string): Promise<void>
  userExists(userId: string): Promise<boolean>
  setPassword(userId: string, password: string): Promise<void>
  logError?(message: string, error: unknown): void
}

export type HandlerOptions = {
  /** Origens permitidas para CORS. Vazio = qualquer origem (a autenticação continua obrigatória). */
  allowedOrigins?: string[]
}

const ROLES: readonly AppRole[] = ['admin', 'manager', 'employee']
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
export const MIN_PASSWORD_LENGTH = 10

// -----------------------------------------------------------------------------
// Validação
// -----------------------------------------------------------------------------

export function validateTemporaryPassword(password: unknown): string | null {
  if (typeof password !== 'string') return 'Informe a senha temporária.'
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `A senha deve ter ao menos ${MIN_PASSWORD_LENGTH} caracteres.`
  }
  if (password.length > 72) return 'A senha deve ter no máximo 72 caracteres.'
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return 'A senha deve conter letras maiúsculas, minúsculas e números.'
  }
  return null
}

type CreateInput = {
  action: 'create'
  mode: 'invite' | 'password'
  email: string
  fullName: string
  role: AppRole
  employeeId: string | null
  temporaryPassword: string | null
}

type ResetInput = {
  action: 'set-temporary-password'
  userId: string
  temporaryPassword: string
}

type ParseResult = { ok: true; value: CreateInput | ResetInput } | { ok: false; message: string }

export function parseRequestBody(body: unknown): ParseResult {
  if (!body || typeof body !== 'object') return { ok: false, message: 'Requisição inválida.' }
  const input = body as Record<string, unknown>

  if (input.action === 'create') {
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
    const fullName = typeof input.fullName === 'string' ? input.fullName.trim() : ''
    const role = input.role
    const mode = input.mode
    const employeeId = input.employeeId ?? null

    if (mode !== 'invite' && mode !== 'password')
      return { ok: false, message: 'Modo de criação inválido.' }
    if (!EMAIL_RE.test(email) || email.length > 254)
      return { ok: false, message: 'Email inválido.' }
    if (fullName.length < 2 || fullName.length > 120) {
      return { ok: false, message: 'Informe o nome completo (2 a 120 caracteres).' }
    }
    if (typeof role !== 'string' || !ROLES.includes(role as AppRole)) {
      return { ok: false, message: 'Papel inválido.' }
    }
    if (employeeId !== null && (typeof employeeId !== 'string' || !UUID_RE.test(employeeId))) {
      return { ok: false, message: 'Funcionário inválido.' }
    }

    let temporaryPassword: string | null = null
    if (mode === 'password') {
      const problem = validateTemporaryPassword(input.temporaryPassword)
      if (problem) return { ok: false, message: problem }
      temporaryPassword = input.temporaryPassword as string
    }

    return {
      ok: true,
      value: {
        action: 'create',
        mode,
        email,
        fullName,
        role: role as AppRole,
        employeeId: employeeId as string | null,
        temporaryPassword,
      },
    }
  }

  if (input.action === 'set-temporary-password') {
    if (typeof input.userId !== 'string' || !UUID_RE.test(input.userId)) {
      return { ok: false, message: 'Usuário inválido.' }
    }
    const problem = validateTemporaryPassword(input.temporaryPassword)
    if (problem) return { ok: false, message: problem }
    return {
      ok: true,
      value: {
        action: 'set-temporary-password',
        userId: input.userId,
        temporaryPassword: input.temporaryPassword as string,
      },
    }
  }

  return { ok: false, message: 'Ação desconhecida.' }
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

export function createAdminUsersHandler(deps: AdminUsersDeps, options: HandlerOptions = {}) {
  const fail = (status: number, code: string, error: string, headers: Record<string, string>) =>
    json(status, { error, code }, headers)

  return async function handle(request: Request): Promise<Response> {
    const headers = corsHeaders(request, options)

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST')
      return fail(405, 'method_not_allowed', 'Método não permitido.', headers)

    // 1. Autenticação
    const authorization = request.headers.get('Authorization') ?? ''
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
    if (!token) return fail(401, 'unauthorized', 'Autenticação necessária.', headers)

    let callerId: string | null
    try {
      callerId = await deps.getCallerId(token)
    } catch (error) {
      deps.logError?.('getCallerId', error)
      callerId = null
    }
    if (!callerId) return fail(401, 'unauthorized', 'Sessão inválida ou expirada.', headers)

    // 2. Autorização (sempre consultada no banco)
    let isAdmin = false
    try {
      isAdmin = await deps.isActiveAdmin(callerId)
    } catch (error) {
      deps.logError?.('isActiveAdmin', error)
      return fail(500, 'internal_error', 'Não foi possível verificar suas permissões.', headers)
    }
    if (!isAdmin) {
      return fail(403, 'forbidden', 'Somente administradores podem gerenciar usuários.', headers)
    }

    // 3. Validação de entrada
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return fail(400, 'invalid_json', 'Corpo da requisição inválido.', headers)
    }
    const parsed = parseRequestBody(body)
    if (!parsed.ok) return fail(400, 'invalid_input', parsed.message, headers)

    try {
      if (parsed.value.action === 'create') {
        return await handleCreate(parsed.value, headers)
      }
      return await handleReset(parsed.value, callerId, headers)
    } catch (error) {
      deps.logError?.('unexpected', error)
      return fail(500, 'internal_error', 'Erro inesperado. Tente novamente.', headers)
    }
  }

  async function handleCreate(
    input: CreateInput,
    headers: Record<string, string>,
  ): Promise<Response> {
    if (input.employeeId) {
      const link = await deps.getEmployeeLink(input.employeeId)
      if (!link.exists || link.archived) {
        return fail(400, 'invalid_employee', 'Funcionário não encontrado ou arquivado.', headers)
      }
      if (link.profileId) {
        return fail(
          409,
          'employee_already_linked',
          'Este funcionário já possui um acesso vinculado.',
          headers,
        )
      }
    }

    const created =
      input.mode === 'invite'
        ? await deps.inviteUser(input.email, input.fullName)
        : await deps.createUserWithPassword(
            input.email,
            input.fullName,
            input.temporaryPassword as string,
          )

    if (!created.ok) {
      if (created.reason === 'already_exists') {
        return fail(409, 'email_exists', 'Já existe um usuário com este email.', headers)
      }
      deps.logError?.('createUser', created.message)
      return fail(
        502,
        'auth_error',
        'O serviço de autenticação recusou a criação do usuário.',
        headers,
      )
    }

    // O perfil é criado pelo trigger como 'employee'; aplica papel, nome e flag.
    try {
      await deps.updateProfile(created.userId, {
        role: input.role,
        fullName: input.fullName,
        mustChangePassword: input.mode === 'password',
      })
      if (input.employeeId) {
        await deps.linkEmployee(input.employeeId, created.userId)
      }
    } catch (error) {
      deps.logError?.('finalizeUser', error)
      // Compensação: não deixa uma conta parcialmente configurada.
      try {
        await deps.deleteUser(created.userId)
      } catch (cleanupError) {
        deps.logError?.('rollbackDeleteUser', cleanupError)
      }
      return fail(500, 'setup_failed', 'Não foi possível concluir o cadastro do usuário.', headers)
    }

    return json(201, { userId: created.userId, mode: input.mode }, headers)
  }

  async function handleReset(
    input: ResetInput,
    callerId: string,
    headers: Record<string, string>,
  ): Promise<Response> {
    if (input.userId === callerId) {
      return fail(
        400,
        'self_reset',
        'Para alterar a própria senha, use "Definir senha" no seu perfil.',
        headers,
      )
    }
    if (!(await deps.userExists(input.userId))) {
      return fail(404, 'user_not_found', 'Usuário não encontrado.', headers)
    }
    await deps.setPassword(input.userId, input.temporaryPassword)
    await deps.updateProfile(input.userId, { mustChangePassword: true })
    return json(200, { userId: input.userId }, headers)
  }
}
