import { getSupabase } from '@/lib/supabase'
import { ensureAffected } from '@/services/service-utils'
import type { EmployeeFormOutput } from '@/schemas/employee.schema'
import type { Tables, TablesInsert } from '@/types/database.types'

export type EmployeeWithRelations = Tables<'employees'> & {
  department: Pick<Tables<'departments'>, 'id' | 'name' | 'deleted_at'> | null
  position: Pick<Tables<'positions'>, 'id' | 'name' | 'deleted_at'> | null
  profile: Pick<Tables<'profiles'>, 'id' | 'email' | 'full_name' | 'role' | 'is_active'> | null
}

const EMPLOYEE_SELECT =
  '*, department:departments(id, name, deleted_at), position:positions(id, name, deleted_at), profile:profiles(id, email, full_name, role, is_active)'

export async function listEmployees(includeArchived: boolean): Promise<EmployeeWithRelations[]> {
  let query = getSupabase().from('employees').select(EMPLOYEE_SELECT).order('full_name')
  if (!includeArchived) query = query.is('deleted_at', null)
  const { data, error } = await query
  if (error) throw error
  return data as unknown as EmployeeWithRelations[]
}

export function toEmployeeRow(input: EmployeeFormOutput): TablesInsert<'employees'> {
  return {
    full_name: input.fullName,
    display_name: input.displayName,
    registration_code: input.registrationCode,
    establishment: input.establishment,
    email: input.email,
    phone: input.phone,
    department_id: input.departmentId,
    position_id: input.positionId,
    status: input.status,
    hire_date: input.hireDate,
    // Desligamento só é registrado quando o status é "desligado".
    termination_date: input.status === 'terminated' ? input.terminationDate : null,
    contract_weekly_minutes: input.contractWeekly,
    color: input.color,
    profile_id: input.profileId,
    notes: input.notes,
  }
}

export async function createEmployee(input: EmployeeFormOutput): Promise<void> {
  const { error } = await getSupabase().from('employees').insert(toEmployeeRow(input))
  if (error) throw error
}

export async function updateEmployee(id: string, input: EmployeeFormOutput): Promise<void> {
  const { data, error } = await getSupabase()
    .from('employees')
    .update(toEmployeeRow(input))
    .eq('id', id)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}

export async function setEmployeeArchived(id: string, archived: boolean): Promise<void> {
  const { data, error } = await getSupabase()
    .from('employees')
    .update({ deleted_at: archived ? new Date().toISOString() : null })
    .eq('id', id)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}
