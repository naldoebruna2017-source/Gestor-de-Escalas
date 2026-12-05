import { describe, expect, it, vi } from 'vitest'

import {
  buildPayload,
  createPushDispatchHandler,
  MAX_AGE_HOURS,
  notificationUrl,
  type PushDispatchDeps,
} from '../../supabase/functions/push-dispatch/handler.ts'

const NOW = new Date('2026-12-05T12:00:00Z')

const notification = (id: string, recipientId: string, type = 'schedule_published') => ({
  id,
  recipientId,
  type,
  title: 'Escala publicada',
  body: 'Escala de 07/12/2026 a 13/12/2026 disponível. Seu Day Off: 09/12.',
})
const subscription = (id: string, profileId: string) => ({
  id,
  profileId,
  endpoint: `https://push.example.com/${id}`,
  p256dh: 'k'.repeat(87),
  auth: 'a'.repeat(22),
})

function makeDeps(overrides: Partial<PushDispatchDeps> = {}): PushDispatchDeps {
  return {
    getCallerProfile: vi.fn().mockResolvedValue({ role: 'manager', isActive: true }),
    claimPending: vi.fn().mockResolvedValue([]),
    listSubscriptions: vi.fn().mockResolvedValue([]),
    send: vi.fn().mockResolvedValue({ ok: true }),
    deleteSubscriptions: vi.fn().mockResolvedValue(undefined),
    now: () => NOW,
    ...overrides,
  }
}

const post = (token: string | null = 'jwt') =>
  new Request('https://fn.local/push-dispatch', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })

describe('push-dispatch handler', () => {
  it('responde ao preflight e exige POST', async () => {
    const handle = createPushDispatchHandler(makeDeps())
    expect((await handle(new Request('https://fn.local', { method: 'OPTIONS' }))).status).toBe(204)
    expect((await handle(new Request('https://fn.local', { method: 'GET' }))).status).toBe(405)
  })

  it('exige autenticação e papel de gestão ativo, sem tocar nas notificações', async () => {
    const deps = makeDeps()
    expect((await createPushDispatchHandler(deps)(post(null))).status).toBe(401)

    const invalid = makeDeps({ getCallerProfile: vi.fn().mockResolvedValue(null) })
    expect((await createPushDispatchHandler(invalid)(post())).status).toBe(401)

    const employee = makeDeps({
      getCallerProfile: vi.fn().mockResolvedValue({ role: 'employee', isActive: true }),
    })
    expect((await createPushDispatchHandler(employee)(post())).status).toBe(403)
    expect(employee.claimPending).not.toHaveBeenCalled()

    const inactive = makeDeps({
      getCallerProfile: vi.fn().mockResolvedValue({ role: 'admin', isActive: false }),
    })
    expect((await createPushDispatchHandler(inactive)(post())).status).toBe(403)
  })

  it('envia cada notificação a todos os aparelhos do destinatário', async () => {
    const deps = makeDeps({
      claimPending: vi
        .fn()
        .mockResolvedValue([notification('n1', 'u1'), notification('n2', 'u2', 'absence_updated')]),
      listSubscriptions: vi
        .fn()
        .mockResolvedValue([subscription('s1', 'u1'), subscription('s2', 'u1')]),
    })
    const response = await createPushDispatchHandler(deps)(post())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ notifications: 2, sent: 2, failed: 0, removed: 0 })
    // Só notificações das últimas MAX_AGE_HOURS horas.
    expect(deps.claimPending).toHaveBeenCalledWith(
      new Date(NOW.getTime() - MAX_AGE_HOURS * 3_600_000),
    )
    expect(deps.listSubscriptions).toHaveBeenCalledWith(['u1', 'u2'])
    expect(deps.send).toHaveBeenCalledTimes(2)
    const [, payload] = (deps.send as ReturnType<typeof vi.fn>).mock.calls[0] as [unknown, string]
    expect(JSON.parse(payload)).toEqual({
      title: 'Escala publicada',
      body: 'Escala de 07/12/2026 a 13/12/2026 disponível. Seu Day Off: 09/12.',
      tag: 'n1',
      url: '/minha-escala',
    })
  })

  it('remove aparelhos desinscritos e segue com os demais', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, gone: true, status: 410 })
      .mockResolvedValueOnce({ ok: false, gone: false, status: 500 })
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce({ ok: true })
    const deps = makeDeps({
      claimPending: vi.fn().mockResolvedValue([notification('n1', 'u1')]),
      listSubscriptions: vi
        .fn()
        .mockResolvedValue([
          subscription('s1', 'u1'),
          subscription('s2', 'u1'),
          subscription('s3', 'u1'),
          subscription('s4', 'u1'),
        ]),
      send,
    })
    const response = await createPushDispatchHandler(deps)(post())
    expect(await response.json()).toEqual({ notifications: 1, sent: 1, failed: 3, removed: 1 })
    expect(deps.deleteSubscriptions).toHaveBeenCalledWith(['s1'])
  })

  it('não consulta aparelhos quando não há pendências e trata falha do banco', async () => {
    const deps = makeDeps()
    const response = await createPushDispatchHandler(deps)(post())
    expect(await response.json()).toEqual({ notifications: 0, sent: 0, failed: 0, removed: 0 })
    expect(deps.listSubscriptions).not.toHaveBeenCalled()

    const broken = makeDeps({ claimPending: vi.fn().mockRejectedValue(new Error('db')) })
    expect((await createPushDispatchHandler(broken)(post())).status).toBe(500)
  })

  it('monta o destino e o conteúdo da notificação', () => {
    expect(notificationUrl('schedule_changed')).toBe('/minha-escala')
    expect(notificationUrl('general')).toBe('/')
    expect(
      JSON.parse(buildPayload({ ...notification('n9', 'u1', 'general'), body: null })),
    ).toEqual({ title: 'Escala publicada', body: '', tag: 'n9', url: '/' })
  })
})
