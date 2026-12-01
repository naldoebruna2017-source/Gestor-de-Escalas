import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { envResult } from '@/lib/env'
import type { Database } from '@/types/database.types'

export type TypedSupabaseClient = SupabaseClient<Database>

/**
 * Cliente Supabase único da aplicação. Fica nulo quando as variáveis de
 * ambiente estão ausentes/inválidas — nesse caso a aplicação exibe a tela de
 * configuração em vez de falhar silenciosamente.
 */
export const supabase: TypedSupabaseClient | null = envResult.ok
  ? createClient<Database>(envResult.env.supabaseUrl, envResult.env.supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null

export function getSupabase(): TypedSupabaseClient {
  if (!supabase) {
    throw new Error('Supabase não configurado. Verifique as variáveis de ambiente.')
  }
  return supabase
}
