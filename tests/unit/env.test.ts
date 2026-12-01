import { describe, expect, it } from 'vitest'

import { isSecretKey, parseEnv } from '@/lib/env'

function fakeJwt(payload: Record<string, unknown>): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.assinatura`
}

describe('parseEnv', () => {
  it('aceita URL e chave publicável válidas', () => {
    const result = parseEnv({
      VITE_SUPABASE_URL: 'https://abcdefgh.supabase.co/',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_1234567890abcdefghij',
    })
    expect(result).toEqual({
      ok: true,
      env: {
        supabaseUrl: 'https://abcdefgh.supabase.co',
        supabasePublishableKey: 'sb_publishable_1234567890abcdefghij',
      },
    })
  })

  it('aceita a anon key legada (JWT com role anon)', () => {
    const result = parseEnv({
      VITE_SUPABASE_URL: 'https://abcdefgh.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: fakeJwt({ role: 'anon' }),
    })
    expect(result.ok).toBe(true)
  })

  it('reporta variáveis ausentes', () => {
    const result = parseEnv({})
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.issues.length).toBeGreaterThanOrEqual(2)
  })

  it('rejeita chaves secretas no frontend', () => {
    for (const key of ['sb_secret_1234567890abcdefghij', fakeJwt({ role: 'service_role' })]) {
      const result = parseEnv({
        VITE_SUPABASE_URL: 'https://abcdefgh.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: key,
      })
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.issues.join(' ')).toMatch(/service_role/)
    }
  })

  it('detecta chave secreta', () => {
    expect(isSecretKey('sb_secret_x')).toBe(true)
    expect(isSecretKey('sb_publishable_x')).toBe(false)
    expect(isSecretKey('não-jwt')).toBe(false)
  })
})
