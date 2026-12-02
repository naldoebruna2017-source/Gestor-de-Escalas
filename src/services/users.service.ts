import { FunctionsHttpError } from '@supabase/supabase-js'

import { AppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase'
import { ensureAffected } from '@/services/service-utils'
import type { CreateUserFormOutput } from '@/schemas/user.schema'
import type { Tables } from '@/types/database.types'
import type { AppRole } from '@/types/domain'

export type UserWithEmployee = Tables<'profiles'> & {
  employees: Array<Pick<Tables<'employees'>, 'id' | 'full_name' | 'deleted_at'>>
}

export async function listUsers(): Promise<UserWithEmployee[]> {
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('*, employees(id, full_name, deleted_at)')
    .order('full_name')
  if (error) throw error
  return data as unknown as UserWithEmployee[]
}

export async function updateUserRole(userId: string, role: AppRole): Promise<void> {
  const { data, error } = await getSupabase()
    .from('profiles')
    .update({ role })
    .eq('id', userId)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}

export async function setUserActive(userId: string, isActive: boolean): Promise<void> {
  const { data, error } = await getSupabase()
    .from('profiles')
    .update({ is_active: isActive })
    .eq('id', userId)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}

// ---------------------------------------------------------------------------
// Edge Function admin-users (operações que exigem service_role no servidor)
// ---------------------------------------------------------------------------

async function invokeAdminUsers<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke<T>('admin-users', { body })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      let message = 'Não foi possível concluir a operação.'
      let code: string | undefined
      try {
        const payload = (await error.context.json()) as { error?: string; code?: string }
        message = payload.error ?? message
        code = payload.code
      } catch {
        // Corpo não-JSON: mantém a mensagem padrão.
      }
      throw new AppError(message, code)
    }
    throw new AppError('Serviço de usuários indisponível. Verifique se a função foi publicada.')
  }
  return data as T
}

export function createUser(input: CreateUserFormOutput): Promise<{ userId: string; mode: string }> {
  return invokeAdminUsers({
    action: 'create',
    mode: input.mode,
    email: input.email,
    fullName: input.fullName,
    role: input.role,
    employeeId: input.employeeId,
    temporaryPassword: input.mode === 'password' ? input.temporaryPassword : undefined,
  })
}

export function setTemporaryPassword(
  userId: string,
  temporaryPassword: string,
): Promise<{ userId: string }> {
  return invokeAdminUsers({ action: 'set-temporary-password', userId, temporaryPassword })
}
