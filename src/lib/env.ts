import { z } from 'zod'

/**
 * Variáveis de ambiente públicas (expostas ao navegador pelo Vite).
 *
 * Somente a URL do projeto e a chave PUBLICÁVEL (anon/publishable) são
 * aceitas. Chaves secretas (service_role / sb_secret_) são rejeitadas para
 * impedir que sejam empacotadas no frontend por engano.
 */

const SECRET_KEY_MESSAGE =
  'Chave secreta detectada. Use a chave pública (publishable/anon); nunca exponha a service_role no frontend.'

function decodeJwtRole(token: string): string | null {
  const payload = token.split('.')[1]
  if (!payload) return null
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const parsed: unknown = JSON.parse(json)
    if (parsed && typeof parsed === 'object' && 'role' in parsed) {
      const role = (parsed as { role: unknown }).role
      return typeof role === 'string' ? role : null
    }
    return null
  } catch {
    return null
  }
}

export function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true
  return decodeJwtRole(key) === 'service_role'
}

const envSchema = z.object({
  VITE_SUPABASE_URL: z
    .url({ message: 'VITE_SUPABASE_URL deve ser uma URL válida (ex.: https://<ref>.supabase.co).' })
    .refine((value) => /^https?:\/\//.test(value), {
      message: 'VITE_SUPABASE_URL deve usar http(s).',
    }),
  VITE_SUPABASE_PUBLISHABLE_KEY: z
    .string({ message: 'VITE_SUPABASE_PUBLISHABLE_KEY não definida.' })
    .trim()
    .min(20, { message: 'VITE_SUPABASE_PUBLISHABLE_KEY parece inválida.' })
    .refine((value) => !isSecretKey(value), { message: SECRET_KEY_MESSAGE }),
  /** Chave PÚBLICA VAPID (notificações push). Opcional: sem ela o push fica desativado. */
  VITE_VAPID_PUBLIC_KEY: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{80,100}$/, {
      message: 'VITE_VAPID_PUBLIC_KEY inválida (chave pública VAPID em base64url).',
    })
    .optional()
    .or(z.literal('').transform(() => undefined)),
})

export type AppEnv = {
  supabaseUrl: string
  supabasePublishableKey: string
  /** Chave pública VAPID; ausente = push desativado. */
  vapidPublicKey?: string
}

export type EnvResult = { ok: true; env: AppEnv } | { ok: false; issues: string[] }

export function parseEnv(source: Record<string, unknown>): EnvResult {
  const result = envSchema.safeParse(source)
  if (!result.success) {
    return { ok: false, issues: result.error.issues.map((issue) => issue.message) }
  }
  return {
    ok: true,
    env: {
      supabaseUrl: result.data.VITE_SUPABASE_URL.replace(/\/+$/, ''),
      supabasePublishableKey: result.data.VITE_SUPABASE_PUBLISHABLE_KEY,
      vapidPublicKey: result.data.VITE_VAPID_PUBLIC_KEY,
    },
  }
}

export const envResult: EnvResult = parseEnv(import.meta.env)
