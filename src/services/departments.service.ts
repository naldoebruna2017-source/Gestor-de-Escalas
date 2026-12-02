import { getSupabase } from '@/lib/supabase'
import { ensureAffected } from '@/services/service-utils'
import type { DepartmentFormOutput, PositionFormOutput } from '@/schemas/department.schema'
import type { Tables } from '@/types/database.types'

export type Department = Tables<'departments'>
export type Position = Tables<'positions'> & {
  department: Pick<Department, 'id' | 'name'> | null
}

// ---------------------------------------------------------------------------
// Setores
// ---------------------------------------------------------------------------

export async function listDepartments(includeArchived: boolean): Promise<Department[]> {
  let query = getSupabase().from('departments').select('*').order('name')
  if (!includeArchived) query = query.is('deleted_at', null)
  const { data, error } = await query
  if (error) throw error
  return data
}

export async function createDepartment(input: DepartmentFormOutput): Promise<Department> {
  const { data, error } = await getSupabase()
    .from('departments')
    .insert({ name: input.name, description: input.description })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateDepartment(id: string, input: DepartmentFormOutput): Promise<void> {
  const { data, error } = await getSupabase()
    .from('departments')
    .update({ name: input.name, description: input.description })
    .eq('id', id)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}

export async function setDepartmentArchived(id: string, archived: boolean): Promise<void> {
  const { data, error } = await getSupabase()
    .from('departments')
    .update({ deleted_at: archived ? new Date().toISOString() : null })
    .eq('id', id)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}

// ---------------------------------------------------------------------------
// Cargos
// ---------------------------------------------------------------------------

export async function listPositions(includeArchived: boolean): Promise<Position[]> {
  let query = getSupabase()
    .from('positions')
    .select('*, department:departments(id, name)')
    .order('name')
  if (!includeArchived) query = query.is('deleted_at', null)
  const { data, error } = await query
  if (error) throw error
  return data as Position[]
}

export async function createPosition(input: PositionFormOutput): Promise<void> {
  const { error } = await getSupabase().from('positions').insert({
    name: input.name,
    department_id: input.departmentId,
    description: input.description,
  })
  if (error) throw error
}

export async function updatePosition(id: string, input: PositionFormOutput): Promise<void> {
  const { data, error } = await getSupabase()
    .from('positions')
    .update({ name: input.name, department_id: input.departmentId, description: input.description })
    .eq('id', id)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}

export async function setPositionArchived(id: string, archived: boolean): Promise<void> {
  const { data, error } = await getSupabase()
    .from('positions')
    .update({ deleted_at: archived ? new Date().toISOString() : null })
    .eq('id', id)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}
