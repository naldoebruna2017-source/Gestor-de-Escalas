import { describe, expect, it, vi } from 'vitest'

import {
  createSheetDownloadHandler,
  exportUrl,
  isAllowedDownloadHost,
  parseSheetLink,
  type SheetDownloadDeps,
} from '../../supabase/functions/sheet-download/handler.ts'

const SHEET_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abc'
const XLSX_BYTES = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4])

function makeDeps(overrides: Partial<SheetDownloadDeps> = {}): SheetDownloadDeps {
  return {
    getCallerProfile: vi.fn().mockResolvedValue({ role: 'manager', isActive: true }),
    fetch: vi.fn().mockResolvedValue(new Response(XLSX_BYTES, { status: 200 })),
    ...overrides,
  }
}

function post(body: unknown, token: string | null = 'jwt') {
  return new Request('https://fn.local/sheet-download', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

const docLink = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?usp=sharing#gid=0`

describe('parseSheetLink', () => {
  it('aceita links de edição, publicados e de contas Workspace', () => {
    expect(parseSheetLink(docLink)).toEqual({ kind: 'document', id: SHEET_ID })
    expect(parseSheetLink(`https://docs.google.com/spreadsheets/d/e/${SHEET_ID}/pubhtml`)).toEqual({
      kind: 'published',
      id: SHEET_ID,
    })
    expect(
      parseSheetLink(`https://docs.google.com/a/bar.com.br/spreadsheets/d/${SHEET_ID}/edit`),
    ).toEqual({ kind: 'document', id: SHEET_ID })
  })

  it('rejeita outros hosts, protocolos e formatos', () => {
    expect(parseSheetLink(`http://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`)).toBeNull()
    expect(parseSheetLink(`https://evil.com/spreadsheets/d/${SHEET_ID}/edit`)).toBeNull()
    expect(parseSheetLink(`https://docs.google.com.evil.com/spreadsheets/d/${SHEET_ID}`)).toBeNull()
    expect(parseSheetLink(`https://user:pw@docs.google.com/spreadsheets/d/${SHEET_ID}`)).toBeNull()
    expect(parseSheetLink(`https://docs.google.com:8443/spreadsheets/d/${SHEET_ID}`)).toBeNull()
    expect(parseSheetLink(`https://docs.google.com/document/d/${SHEET_ID}/edit`)).toBeNull()
    expect(parseSheetLink('https://docs.google.com/spreadsheets/d/curto/edit')).toBeNull()
    expect(parseSheetLink('https://docs.google.com/spreadsheets/d/..%2F..%2Fx/edit')).toBeNull()
    expect(parseSheetLink('não é link')).toBeNull()
    expect(parseSheetLink(42)).toBeNull()
  })

  it('monta a URL de exportação a partir apenas do identificador', () => {
    expect(exportUrl({ kind: 'document', id: SHEET_ID })).toBe(
      `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx`,
    )
    expect(exportUrl({ kind: 'published', id: SHEET_ID })).toBe(
      `https://docs.google.com/spreadsheets/d/e/${SHEET_ID}/pub?output=xlsx`,
    )
  })

  it('só segue redirecionamentos para hosts do Google', () => {
    expect(isAllowedDownloadHost('doc-0s-8c-sheets.googleusercontent.com')).toBe(true)
    expect(isAllowedDownloadHost('docs.google.com')).toBe(true)
    expect(isAllowedDownloadHost('accounts.google.com')).toBe(false)
    expect(isAllowedDownloadHost('googleusercontent.com.evil.com')).toBe(false)
  })
})

describe('sheet-download handler', () => {
  it('responde ao preflight e rejeita métodos diferentes de POST', async () => {
    const handle = createSheetDownloadHandler(makeDeps())
    const preflight = await handle(new Request('https://fn.local', { method: 'OPTIONS' }))
    expect(preflight.status).toBe(204)
    const get = await handle(new Request('https://fn.local', { method: 'GET' }))
    expect(get.status).toBe(405)
  })

  it('exige autenticação e papel de gestão ativo', async () => {
    expect(
      (await createSheetDownloadHandler(makeDeps())(post({ url: docLink }, null))).status,
    ).toBe(401)

    const invalid = makeDeps({ getCallerProfile: vi.fn().mockResolvedValue(null) })
    expect((await createSheetDownloadHandler(invalid)(post({ url: docLink }))).status).toBe(401)

    const employee = makeDeps({
      getCallerProfile: vi.fn().mockResolvedValue({ role: 'employee', isActive: true }),
    })
    const forbidden = await createSheetDownloadHandler(employee)(post({ url: docLink }))
    expect(forbidden.status).toBe(403)
    expect(employee.fetch).not.toHaveBeenCalled()

    const inactive = makeDeps({
      getCallerProfile: vi.fn().mockResolvedValue({ role: 'admin', isActive: false }),
    })
    expect((await createSheetDownloadHandler(inactive)(post({ url: docLink }))).status).toBe(403)

    const broken = makeDeps({ getCallerProfile: vi.fn().mockRejectedValue(new Error('db')) })
    expect((await createSheetDownloadHandler(broken)(post({ url: docLink }))).status).toBe(500)
  })

  it('valida o corpo e o link', async () => {
    const deps = makeDeps()
    const handle = createSheetDownloadHandler(deps)
    expect((await handle(post('{'))).status).toBe(400)
    const response = await handle(post({ url: 'https://169.254.169.254/latest/meta-data' }))
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: 'invalid_link' })
    expect(deps.fetch).not.toHaveBeenCalled()
  })

  it('baixa o .xlsx pela URL de exportação montada no servidor', async () => {
    const deps = makeDeps()
    const response = await createSheetDownloadHandler(deps)(post({ url: docLink }))
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('application/octet-stream')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(XLSX_BYTES)
    expect(deps.fetch).toHaveBeenCalledWith(
      `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx`,
      expect.objectContaining({ redirect: 'manual', method: 'GET' }),
    )
  })

  it('segue redirecionamentos do Google', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 307,
          headers: { Location: 'https://doc-0s.googleusercontent.com/export/abc' },
        }),
      )
      .mockResolvedValueOnce(new Response(XLSX_BYTES, { status: 200 }))
    const response = await createSheetDownloadHandler(makeDeps({ fetch }))(post({ url: docLink }))
    expect(response.status).toBe(200)
    expect(fetch).toHaveBeenLastCalledWith(
      'https://doc-0s.googleusercontent.com/export/abc',
      expect.anything(),
    )
  })

  it('planilha privada: redirecionamento para login ou página HTML', async () => {
    const toLogin = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { Location: 'https://accounts.google.com/ServiceLogin?continue=x' },
      }),
    )
    const first = await createSheetDownloadHandler(makeDeps({ fetch: toLogin }))(
      post({ url: docLink }),
    )
    expect(first.status).toBe(403)
    expect(await first.json()).toMatchObject({ code: 'not_shared' })
    expect(toLogin).toHaveBeenCalledTimes(1)

    const html = vi
      .fn()
      .mockResolvedValue(new Response('<!doctype html><html></html>', { status: 200 }))
    const second = await createSheetDownloadHandler(makeDeps({ fetch: html }))(
      post({ url: docLink }),
    )
    expect(second.status).toBe(403)
  })

  it('trata planilha inexistente, falhas e redirecionamentos em excesso', async () => {
    const notFound = vi.fn().mockResolvedValue(new Response('x', { status: 404 }))
    expect(
      (await createSheetDownloadHandler(makeDeps({ fetch: notFound }))(post({ url: docLink })))
        .status,
    ).toBe(404)

    const upstream = vi.fn().mockResolvedValue(new Response('x', { status: 500 }))
    expect(
      (await createSheetDownloadHandler(makeDeps({ fetch: upstream }))(post({ url: docLink })))
        .status,
    ).toBe(502)

    const loop = vi.fn().mockImplementation(
      async () =>
        new Response(null, {
          status: 302,
          headers: { Location: 'https://docs.google.com/spreadsheets/d/x/export' },
        }),
    )
    const looped = await createSheetDownloadHandler(makeDeps({ fetch: loop }))(
      post({ url: docLink }),
    )
    expect(looped.status).toBe(502)
    expect(await looped.json()).toMatchObject({ code: 'too_many_redirects' })

    const network = vi.fn().mockRejectedValue(new TypeError('network'))
    expect(
      (await createSheetDownloadHandler(makeDeps({ fetch: network }))(post({ url: docLink })))
        .status,
    ).toBe(502)
  })

  it('limita o tamanho do arquivo', async () => {
    const big = new Uint8Array(64)
    big.set(XLSX_BYTES)
    const fetch = vi.fn().mockResolvedValue(new Response(big, { status: 200 }))
    const response = await createSheetDownloadHandler(makeDeps({ fetch }), { maxBytes: 32 })(
      post({ url: docLink }),
    )
    expect(response.status).toBe(413)

    const declared = vi
      .fn()
      .mockResolvedValue(
        new Response(XLSX_BYTES, { status: 200, headers: { 'Content-Length': '999999999' } }),
      )
    expect(
      (await createSheetDownloadHandler(makeDeps({ fetch: declared }))(post({ url: docLink })))
        .status,
    ).toBe(413)
  })

  it('restringe o CORS às origens configuradas', async () => {
    const handle = createSheetDownloadHandler(makeDeps(), {
      allowedOrigins: ['https://app.vercel.app'],
    })
    const request = new Request('https://fn.local', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.com' },
    })
    const response = await handle(request)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://app.vercel.app')
  })
})
