import { getSupabase } from '@/lib/supabase'
import type { SubscriptionKeys } from '@/lib/push'
import { invokeEdgeFunction } from '@/services/service-utils'

/** Grava a inscrição deste aparelho para o usuário autenticado. */
export async function registerPushSubscription(keys: SubscriptionKeys): Promise<void> {
  const { error } = await getSupabase().rpc('register_push_subscription', {
    p_endpoint: keys.endpoint,
    p_p256dh: keys.p256dh,
    p_auth: keys.auth,
    p_user_agent: navigator.userAgent.slice(0, 500),
  })
  if (error) throw error
}

/** Remove a inscrição do aparelho (somente se for do próprio usuário). */
export async function unregisterPushSubscription(endpoint: string): Promise<void> {
  const { error } = await getSupabase().rpc('unregister_push_subscription', {
    p_endpoint: endpoint,
  })
  if (error) throw error
}

export type PushDispatchResult = {
  notifications: number
  sent: number
  failed: number
  removed: number
}

/**
 * Envia por push as notificações pendentes (Edge Function push-dispatch).
 * Chamado pela gestão após publicar escalas ou responder ausências. Falhas
 * não interrompem a ação principal: a notificação continua no sino do app.
 */
export function dispatchPush(): void {
  invokeEdgeFunction<PushDispatchResult>(
    'push-dispatch',
    {},
    'Serviço de notificações indisponível.',
  ).catch(() => {
    // Silencioso: o push é complementar ao sino.
  })
}
