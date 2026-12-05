/**
 * Lógica da Edge Function `push-dispatch` — envia as notificações push
 * pendentes (notifications.push_sent_at nulo) para os aparelhos inscritos de
 * cada destinatário.
 *
 * Chamada pelo app da gestão logo após ações que geram notificações
 * (publicar escala, aprovar/recusar ausência). É idempotente: cada
 * notificação é "reservada" (push_sent_at preenchido) antes do envio, então
 * chamadas simultâneas não enviam em dobro. Notificações antigas (mais de
 * MAX_AGE_HOURS) não são enviadas.
 *
 * Este módulo não depende do runtime Deno nem do SDK do Supabase (injeção de
 * dependências), para ser testado com Vitest.
 *
 * Requisição: POST (corpo ignorado). Autorização: administradores e gerentes
 * ativos (verificado no banco a cada chamada).
 * Resposta 200: { notifications, sent, failed, removed }.
 */

export type CallerProfile = { role: 'admin' | 'manager' | 'employee'; isActive: boolean }

export type PendingNotification = {
  id: string
  recipientId: string
  type: string
  title: string
  body: string | null
}

export type PushSubscriptionRow = {
  id: string
  profileId: string
  endpoint: string
  p256dh: string
  auth: string
}

/** ok; gone = aparelho desinscrito (404/410), a inscrição deve ser removida. */
export type SendResult = { ok: true } | { ok: false; gone: boolean; status?: number }

export interface PushDispatchDeps {
  getCallerProfile(accessToken: string): Promise<CallerProfile | null>
  /** Marca como enviadas e devolve as notificações pendentes criadas após `since`. */
  claimPending(since: Date): Promise<PendingNotification[]>
  listSubscriptions(profileIds: string[]): Promise<PushSubscriptionRow[]>
  send(subscription: PushSubscriptionRow, payload: string): Promise<SendResult>
  deleteSubscriptions(ids: string[]): Promise<void>
  now?(): Date
  logError?(message: string, error: unknown): void
}

export type HandlerOptions = { allowedOrigins?: string[] }

export const MAX_AGE_HOURS = 48

/** Página aberta ao tocar na notificação. */
export function notificationUrl(type: string): string {
  return type === 'schedule_published' || type === 'schedule_changed' || type === 'absence_updated'
    ? '/minha-escala'
    : '/'
}

/** Conteúdo enviado ao service worker (public/sw.js). */
export function buildPayload(notification: PendingNotification): string {
  return JSON.stringify({
    title: notification.title,
    body: notification.body ?? '',
    tag: notification.id,
    url: notificationUrl(notification.type),
  })
}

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

export function createPushDispatchHandler(deps: PushDispatchDeps, options: HandlerOptions = {}) {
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
      return fail(403, 'forbidden', 'Somente a gestão pode enviar notificações.')
    }

    // 3. Envio
    try {
      const now = deps.now?.() ?? new Date()
      const since = new Date(now.getTime() - MAX_AGE_HOURS * 3_600_000)
      const pending = await deps.claimPending(since)
      if (pending.length === 0) {
        return json(200, { notifications: 0, sent: 0, failed: 0, removed: 0 }, headers)
      }

      const recipients = [...new Set(pending.map((item) => item.recipientId))]
      const subscriptions = await deps.listSubscriptions(recipients)
      const byProfile = new Map<string, PushSubscriptionRow[]>()
      for (const subscription of subscriptions) {
        byProfile.set(subscription.profileId, [
          ...(byProfile.get(subscription.profileId) ?? []),
          subscription,
        ])
      }

      let sent = 0
      let failed = 0
      const gone = new Set<string>()
      const jobs = pending.flatMap((notification) =>
        (byProfile.get(notification.recipientId) ?? []).map((subscription) => ({
          subscription,
          payload: buildPayload(notification),
        })),
      )
      const results = await Promise.allSettled(
        jobs.map(({ subscription, payload }) => deps.send(subscription, payload)),
      )
      results.forEach((result, index) => {
        const subscription = jobs[index]?.subscription
        if (result.status === 'fulfilled' && result.value.ok) {
          sent += 1
          return
        }
        failed += 1
        if (
          result.status === 'fulfilled' &&
          !result.value.ok &&
          result.value.gone &&
          subscription
        ) {
          gone.add(subscription.id)
        } else if (result.status === 'rejected') {
          deps.logError?.('send', result.reason)
        }
      })

      if (gone.size > 0) await deps.deleteSubscriptions([...gone])

      return json(200, { notifications: pending.length, sent, failed, removed: gone.size }, headers)
    } catch (error) {
      deps.logError?.('dispatch', error)
      return fail(500, 'internal_error', 'Não foi possível enviar as notificações.')
    }
  }
}
