import { describe, expect, it } from 'vitest'

import { loginSchema } from '@/schemas/auth.schema'

describe('loginSchema', () => {
  it('normaliza espaços e aceita credenciais válidas', () => {
    const result = loginSchema.safeParse({ email: '  gerente@bar.com.br ', password: 'x' })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.email).toBe('gerente@bar.com.br')
  })

  it('exige email válido e senha', () => {
    const result = loginSchema.safeParse({ email: 'invalido', password: '' })
    expect(result.success).toBe(false)
    if (!result.success) {
      const messages = result.error.issues.map((issue) => issue.message)
      expect(messages).toContain('Email inválido.')
      expect(messages).toContain('Informe a senha.')
    }
  })
})
