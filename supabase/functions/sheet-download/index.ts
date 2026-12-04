/**
 * Edge Function `sheet-download` — ponto de entrada no runtime do Supabase (Deno).
 *
 * Não usa a service_role: o perfil do chamador é lido com o PRÓPRIO token dele
 * (a RLS de profiles permite ler o próprio registro), e o papel é conferido no
 * handler. Deploy: npx supabase functions deploy sheet-download
 * Variável opcional: ALLOWED_ORIGINS (lista separada por vírgulas).
 */
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

import { createSheetDownloadHandler, type CallerProfile } from './handler.ts'

function requireEnv(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}`)
  return value
}

/** Chave pública injetada pelo Supabase: a legada (anon) ou a nova publicável. */
function publicKey(): string {
  const legacy = Deno.env.get('SUPABASE_ANON_KEY')
  if (legacy) return legacy
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}') as Record<
      string,
      string
    >
    const key = keys.default ?? Object.values(keys)[0]
    if (key) return key
  } catch {
    // Formato inesperado: cai no erro abaixo.
  }
  throw new Error(
    'Chave pública do Supabase ausente (SUPABASE_ANON_KEY ou SUPABASE_PUBLISHABLE_KEYS).',
  )
}

const supabaseUrl = requireEnv('SUPABASE_URL')
const anonKey = publicKey()

const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

Deno.serve(
  createSheetDownloadHandler(
    {
      async getCallerProfile(token) {
        const client = createClient(supabaseUrl, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
          global: { headers: { Authorization: `Bearer ${token}` } },
        })
        const { data: userData, error: userError } = await client.auth.getUser(token)
        if (userError || !userData.user) return null

        const { data, error } = await client
          .from('profiles')
          .select('role, is_active')
          .eq('id', userData.user.id)
          .maybeSingle()
        if (error) throw error
        if (!data) return null
        return { role: data.role, isActive: data.is_active } as CallerProfile
      },
      fetch: (input, init) => fetch(input, init),
      logError(message, error) {
        console.error(`[sheet-download] ${message}`, error)
      },
    },
    { allowedOrigins },
  ),
)
