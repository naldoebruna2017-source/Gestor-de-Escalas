import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const invoke = vi.fn()
vi.mock('@/lib/supabase', () => ({
  getSupabase: () => ({ functions: { invoke } }),
}))

const { createUser, setTemporaryPassword } = await import('@/services/users.service')

describe('users.service (Edge Function admin-users)', () => {
  beforeEach(() => invoke.mockReset())

  it('envia a ação de criação sem senha no modo convite', async () => {
    invoke.mockResolvedValue({ data: { userId: 'u1', mode: 'invite' }, error: null })
    await createUser({
      mode: 'invite',
      fullName: 'Nova',
      email: 'nova@bar.com',
      role: 'manager',
      employeeId: null,
      temporaryPassword: 'ignorada',
    })
    expect(invoke).toHaveBeenCalledWith('admin-users', {
      body: {
        action: 'create',
        mode: 'invite',
        email: 'nova@bar.com',
        fullName: 'Nova',
        role: 'manager',
        employeeId: null,
        temporaryPassword: undefined,
      },
    })
  })

  it('propaga a mensagem de erro retornada pela função', async () => {
    const response = new Response(
      JSON.stringify({ error: 'Já existe um usuário com este email.', code: 'email_exists' }),
      {
        status: 409,
      },
    )
    invoke.mockResolvedValue({ data: null, error: new FunctionsHttpError(response) })
    await expect(setTemporaryPassword('u1', 'SenhaForte123')).rejects.toMatchObject({
      message: 'Já existe um usuário com este email.',
      code: 'email_exists',
    })
  })

  it('informa quando a função não está disponível', async () => {
    invoke.mockResolvedValue({ data: null, error: new FunctionsFetchError(new Error('offline')) })
    await expect(setTemporaryPassword('u1', 'SenhaForte123')).rejects.toThrow(/indisponível/)
  })
})
