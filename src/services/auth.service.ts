import type { AuthError } from '@supabase/supabase-js'

import { getSupabase } from '@/lib/supabase'
import type { Profile } from '@/types/domain'

/** Mensagens amigáveis para erros comuns do Supabase Auth. */
export function translateAuthError(error: AuthError | Error): string {
  const code = 'code' in error ? error.code : undefined
  switch (code) {
    case 'invalid_credentials':
      return 'Email ou senha incorretos.'
    case 'email_not_confirmed':
      return 'Email ainda não confirmado. Verifique sua caixa de entrada.'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Muitas tentativas. Aguarde alguns instantes e tente novamente.'
    case 'user_banned':
      return 'Acesso bloqueado. Procure o administrador.'
    default:
      if (/invalid login credentials/i.test(error.message ?? '')) {
        return 'Email ou senha incorretos.'
      }
      if (error.message?.toLowerCase().includes('fetch')) {
        return 'Não foi possível conectar ao servidor. Verifique sua conexão.'
      }
      return 'Não foi possível entrar. Tente novamente.'
  }
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await getSupabase().auth.signInWithPassword({ email, password })
  if (error) throw new Error(translateAuthError(error))
}

export async function signOut(): Promise<void> {
  const { error } = await getSupabase().auth.signOut()
  if (error) throw new Error('Não foi possível sair. Tente novamente.')
}

/** Perfil do usuário autenticado (protegido por RLS: apenas o próprio). */
export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw error
  return data
}
