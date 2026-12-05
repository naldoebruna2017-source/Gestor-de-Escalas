import { describe, expect, it } from 'vitest'

import { parseEnv } from '@/lib/env'
import { isIos, urlBase64ToUint8Array } from '@/lib/push'

const BASE = {
  VITE_SUPABASE_URL: 'https://abcdefgh.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_1234567890abcdefghij',
}
// Formato de uma chave pública VAPID (65 bytes em base64url = 87 caracteres).
const VAPID = `B${'a1_-'.repeat(21)}xy`

describe('VITE_VAPID_PUBLIC_KEY', () => {
  it('é opcional (vazia = push desativado)', () => {
    const result = parseEnv({ ...BASE, VITE_VAPID_PUBLIC_KEY: '' })
    expect(result.ok && result.env.vapidPublicKey).toBeUndefined()
  })

  it('aceita chave pública VAPID', () => {
    const result = parseEnv({ ...BASE, VITE_VAPID_PUBLIC_KEY: VAPID })
    expect(result.ok && result.env.vapidPublicKey).toBe(VAPID)
  })

  it('rejeita valor que não é chave VAPID', () => {
    expect(parseEnv({ ...BASE, VITE_VAPID_PUBLIC_KEY: 'chave privada?' }).ok).toBe(false)
  })
})

describe('push no navegador', () => {
  it('converte base64url em bytes', () => {
    expect([...urlBase64ToUint8Array('AQID_-8')]).toEqual([1, 2, 3, 255, 239])
  })

  it('detecta iPhone e iPad', () => {
    expect(isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe(true)
    expect(isIos('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe(false)
  })
})
