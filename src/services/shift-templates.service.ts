import { getSupabase } from '@/lib/supabase'
import { ensureAffected } from '@/services/service-utils'
import type { ShiftTemplateFormOutput } from '@/schemas/shift-template.schema'
import type { Tables, TablesInsert } from '@/types/database.types'

export type ShiftTemplateWithDepartment = Tables<'shift_templates'> & {
  department: Pick<Tables<'departments'>, 'id' | 'name'> | null
}

export async function listShiftTemplates(
  includeArchived: boolean,
): Promise<ShiftTemplateWithDepartment[]> {
  let query = getSupabase()
    .from('shift_templates')
    .select('*, department:departments(id, name)')
    .order('start_time')
    .order('name')
  if (!includeArchived) query = query.is('deleted_at', null)
  const { data, error } = await query
  if (error) throw error
  return data as unknown as ShiftTemplateWithDepartment[]
}

function toRow(input: ShiftTemplateFormOutput): TablesInsert<'shift_templates'> {
  return {
    name: input.name,
    code: input.code,
    start_time: input.startTime,
    end_time: input.endTime,
    break_minutes: input.breakMinutes,
    is_special: input.isSpecial,
    is_active: input.isActive,
    color: input.color,
    department_id: input.departmentId,
  }
}

export async function createShiftTemplate(input: ShiftTemplateFormOutput): Promise<void> {
  const { error } = await getSupabase().from('shift_templates').insert(toRow(input))
  if (error) throw error
}

export async function updateShiftTemplate(
  id: string,
  input: ShiftTemplateFormOutput,
): Promise<void> {
  const { data, error } = await getSupabase()
    .from('shift_templates')
    .update(toRow(input))
    .eq('id', id)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}

export async function setShiftTemplateArchived(id: string, archived: boolean): Promise<void> {
  const { data, error } = await getSupabase()
    .from('shift_templates')
    .update({ deleted_at: archived ? new Date().toISOString() : null })
    .eq('id', id)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}
