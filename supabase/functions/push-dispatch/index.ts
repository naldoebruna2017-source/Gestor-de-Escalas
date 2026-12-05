/**
 * Edge Function `push-dispatch` — ponto de entrada no runtime do Supabase (Deno).
 *
 * Usa a service_role SOMENTE aqui, no servidor (ler inscrições de outros
 * usuários e marcar notificações como enviadas). A chave privada VAPID fica
 * nos secrets da função e nunca vai ao navegador.
 *
 * Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto: ou https:).
 * Opcional: ALLOWED_ORIGINS (lista separada por vírgulas).
 * Deploy: npx supabase functions deploy push-dispatch
 */
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import webpush from 'npm:web-push@3.6.7'

import { createPushDispatchHandler, type CallerProfile } from './handler.ts'

/** Lê a variável sem espaços, quebras de linha ou aspas que vêm ao colar no painel. */
function requireEnv(name: string): string {
  const value = (Deno.env.get(name) ?? '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim()
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}`)
  return value
}

/** Chave administrativa injetada pelo Supabase (legada ou nova chave secreta). */
function adminKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>
    const key = keys.default ?? Object.values(keys)[0]
    if (key) return key
  } catch {
    // Formato inesperado: cai no erro abaixo.
  }
  throw new Error(
    'Chave administrativa do Supabase ausente (SUPABASE_SERVICE_ROLE_KEY ou SUPABASE_SECRET_KEYS).',
  )
}

const admin = createClient(requireEnv('SUPABASE_URL'), adminKey(), {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})

// Configurado na primeira chamada autorizada: um secret ausente/inválido não
// derruba a função (CORS e 401/403 continuam respondendo) e aparece no log.
let vapidReady = false
function ensureVapid(): void {
  if (vapidReady) return
  webpush.setVapidDetails(
    requireEnv('VAPID_SUBJECT'),
    requireEnv('VAPID_PUBLIC_KEY'),
    requireEnv('VAPID_PRIVATE_KEY'),
  )
  vapidReady = true
}

// Confere a configuração ao iniciar (só registra no log; não interrompe a função).
try {
  ensureVapid()
} catch (error) {
  console.error('[push-dispatch] configuração VAPID inválida:', (error as Error).message)
}

const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

Deno.serve(
  createPushDispatchHandler(
    {
      async getCallerProfile(token) {
        const { data: userData, error: userError } = await admin.auth.getUser(token)
        if (userError || !userData.user) return null
        const { data, error } = await admin
          .from('profiles')
          .select('role, is_active')
          .eq('id', userData.user.id)
          .maybeSingle()
        if (error) throw error
        if (!data) return null
        return { role: data.role, isActive: data.is_active } as CallerProfile
      },

      async claimPending(since) {
        // Valida as chaves VAPID antes de reservar: se faltarem, nada é marcado como enviado.
        ensureVapid()
        // UPDATE … WHERE push_sent_at IS NULL: reserva atômica (sem envio em dobro).
        const { data, error } = await admin
          .from('notifications')
          .update({ push_sent_at: new Date().toISOString() })
          .is('push_sent_at', null)
          .gte('created_at', since.toISOString())
          .select('id, recipient_id, type, title, body')
        if (error) throw error
        return (data ?? []).map((row) => ({
          id: row.id as string,
          recipientId: row.recipient_id as string,
          type: row.type as string,
          title: row.title as string,
          body: (row.body as string | null) ?? null,
        }))
      },

      async listSubscriptions(profileIds) {
        const { data, error } = await admin
          .from('push_subscriptions')
          .select('id, profile_id, endpoint, p256dh, auth')
          .in('profile_id', profileIds)
        if (error) throw error
        return (data ?? []).map((row) => ({
          id: row.id as string,
          profileId: row.profile_id as string,
          endpoint: row.endpoint as string,
          p256dh: row.p256dh as string,
          auth: row.auth as string,
        }))
      },

      async send(subscription, payload) {
        try {
          await webpush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            },
            payload,
            { TTL: 24 * 3600, urgency: 'high' },
          )
          return { ok: true }
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode
          return { ok: false, gone: status === 404 || status === 410, status }
        }
      },

      async deleteSubscriptions(ids) {
        const { error } = await admin.from('push_subscriptions').delete().in('id', ids)
        if (error) throw error
      },

      logError(message, error) {
        console.error(`[push-dispatch] ${message}`, error)
      },
    },
    { allowedOrigins },
  ),
)
