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

/**
 * Envia o email de redefinição de senha. Por segurança, a resposta é sempre
 * a mesma, exista ou não uma conta com o email informado.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/definir-senha`,
  })
  if (error && error.code !== 'user_not_found') {
    throw new Error(translateAuthError(error))
  }
}

export type EmailOtpLinkType = 'invite' | 'recovery'

/** Valida o link recebido por email (convite/recuperação) e abre a sessão. */
export async function verifyEmailLink(tokenHash: string, type: EmailOtpLinkType): Promise<void> {
  const { error } = await getSupabase().auth.verifyOtp({ token_hash: tokenHash, type })
  if (error) {
    throw new Error('Link inválido ou expirado. Solicite um novo ao administrador.')
  }
}

/** Define a nova senha do usuário autenticado e encerra a troca obrigatória. */
export async function updatePassword(userId: string, password: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    if (error.code === 'same_password') {
      throw new Error('A nova senha deve ser diferente da atual.')
    }
    if (error.code === 'weak_password') {
      throw new Error(
        'Senha fraca. Use ao menos 10 caracteres com maiúsculas, minúsculas e números.',
      )
    }
    throw new Error(translateAuthError(error))
  }
  const { error: profileError } = await supabase
    .from('profiles')
    .update({ must_change_password: false })
    .eq('id', userId)
  if (profileError) throw profileError
}
