import { describe, expect, it } from 'vitest'

import { translateAuthError } from '@/services/auth.service'

function authError(message: string, code?: string) {
  return Object.assign(new Error(message), code ? { code } : {})
}

describe('translateAuthError', () => {
  it('traduz credenciais inválidas pelo código ou pela mensagem', () => {
    expect(translateAuthError(authError('x', 'invalid_credentials'))).toBe(
      'Email ou senha incorretos.',
    )
    expect(translateAuthError(authError('Invalid login credentials'))).toBe(
      'Email ou senha incorretos.',
    )
  })

  it('traduz limite de tentativas e falha de rede', () => {
    expect(translateAuthError(authError('x', 'over_request_rate_limit'))).toMatch(
      /Muitas tentativas/,
    )
    expect(translateAuthError(authError('Failed to fetch'))).toMatch(/conectar ao servidor/)
  })

  it('usa mensagem genérica para erros desconhecidos', () => {
    expect(translateAuthError(authError('boom'))).toBe('Não foi possível entrar. Tente novamente.')
  })
})
