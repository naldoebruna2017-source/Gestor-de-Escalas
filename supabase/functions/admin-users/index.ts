/**
 * Edge Function `admin-users` — ponto de entrada no runtime do Supabase (Deno).
 *
 * A chave service_role existe SOMENTE aqui, no servidor, lida das variáveis
 * injetadas pelo Supabase. Nunca é enviada ao navegador.
 *
 * Deploy: npx supabase functions deploy admin-users
 * Variável opcional: ALLOWED_ORIGINS (lista separada por vírgulas).
 */
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0'

import { createAdminUsersHandler, type AdminUsersDeps, type CreateUserResult } from './handler.ts'

function requireEnv(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}`)
  return value
}

/**
 * Chave administrativa injetada pelo Supabase: a legada (SUPABASE_SERVICE_ROLE_KEY)
 * ou, se as chaves legadas forem desativadas, a nova chave secreta
 * (SUPABASE_SECRET_KEYS, objeto JSON { nome: chave }).
 */
function adminKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>
    const key = keys.default ?? Object.values(keys)[0]
    if (key) return key
  } catch {
    // Formato inesperado: cai no erro abaixo.
  }
  throw new Error(
    'Chave administrativa do Supabase ausente (SUPABASE_SERVICE_ROLE_KEY ou SUPABASE_SECRET_KEYS).',
  )
}

const admin: SupabaseClient = createClient(requireEnv('SUPABASE_URL'), adminKey(), {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})

function isAlreadyRegistered(error: { code?: string; message?: string; status?: number }): boolean {
  return (
    error.code === 'email_exists' ||
    error.code === 'user_already_exists' ||
    /already (been )?registered|already exists/i.test(error.message ?? '')
  )
}

function toCreateResult(
  data: { user: { id: string } | null },
  error: { code?: string; message?: string } | null,
): CreateUserResult {
  if (error || !data.user) {
    const failure = error ?? { message: 'Usuário não retornado.' }
    return {
      ok: false,
      reason: isAlreadyRegistered(failure) ? 'already_exists' : 'error',
      message: failure.message ?? 'Erro desconhecido.',
    }
  }
  return { ok: true, userId: data.user.id }
}

const deps: AdminUsersDeps = {
  async getCallerId(token) {
    const { data, error } = await admin.auth.getUser(token)
    return error || !data.user ? null : data.user.id
  },

  async isActiveAdmin(userId) {
    const { data, error } = await admin
      .from('profiles')
      .select('id')
      .eq('id', userId)
      .eq('role', 'admin')
      .eq('is_active', true)
      .maybeSingle()
    if (error) throw error
    return data !== null
  },

  async getEmployeeLink(employeeId) {
    const { data, error } = await admin
      .from('employees')
      .select('id, profile_id, deleted_at')
      .eq('id', employeeId)
      .maybeSingle()
    if (error) throw error
    return {
      exists: data !== null,
      archived: Boolean(data?.deleted_at),
      profileId: (data?.profile_id as string | null) ?? null,
    }
  },

  async inviteUser(email, fullName) {
    // O link do email é definido pelo template "Invite user" (ver README).
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName },
    })
    return toCreateResult(data, error)
  },

  async createUserWithPassword(email, fullName, password) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    })
    return toCreateResult(data, error)
  },

  async updateProfile(userId, patch) {
    const update: Record<string, unknown> = {}
    if (patch.role !== undefined) update.role = patch.role
    if (patch.fullName !== undefined) update.full_name = patch.fullName
    if (patch.mustChangePassword !== undefined)
      update.must_change_password = patch.mustChangePassword
    const { error } = await admin.from('profiles').update(update).eq('id', userId)
    if (error) throw error
  },

  async linkEmployee(employeeId, userId) {
    const { data, error } = await admin
      .from('employees')
      .update({ profile_id: userId })
      .eq('id', employeeId)
      .is('profile_id', null)
      .select('id')
    if (error) throw error
    if (!data || data.length !== 1) throw new Error('Funcionário já vinculado por outra operação.')
  },

  async deleteUser(userId) {
    const { error } = await admin.auth.admin.deleteUser(userId)
    if (error) throw error
  },

  async userExists(userId) {
    const { data, error } = await admin.auth.admin.getUserById(userId)
    return !error && data.user !== null
  },

  async setPassword(userId, password) {
    const { error } = await admin.auth.admin.updateUserById(userId, { password })
    if (error) throw error
  },

  logError(message, error) {
    console.error(`[admin-users] ${message}`, error)
  },
}

const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

Deno.serve(createAdminUsersHandler(deps, { allowedOrigins }))
