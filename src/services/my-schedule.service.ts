import { getSupabase } from '@/lib/supabase'
import type { Tables } from '@/types/database.types'

export type MyEmployee = Pick<
  Tables<'employees'>,
  'id' | 'full_name' | 'display_name' | 'contract_weekly_minutes'
> & {
  department: Pick<Tables<'departments'>, 'name'> | null
  position: Pick<Tables<'positions'>, 'name'> | null
}

export type MyPublishedEntry = Tables<'published_schedule_entries'> & {
  shift_template: Pick<Tables<'shift_templates'>, 'name' | 'code'> | null
}

/** Cadastro de funcionário vinculado ao login (null se não houver vínculo). */
export async function getMyEmployee(userId: string): Promise<MyEmployee | null> {
  const { data, error } = await getSupabase()
    .from('employees')
    .select(
      'id, full_name, display_name, contract_weekly_minutes, department:departments(name), position:positions(name)',
    )
    .eq('profile_id', userId)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw error
  return data as unknown as MyEmployee | null
}

/** Escala PUBLICADA do funcionário entre duas datas (RLS: somente a própria). */
export async function listMyPublishedEntries(
  employeeId: string,
  from: string,
  to: string,
): Promise<MyPublishedEntry[]> {
  const { data, error } = await getSupabase()
    .from('published_schedule_entries')
    .select('*, shift_template:shift_templates(name, code)')
    .eq('employee_id', employeeId)
    .gte('work_date', from)
    .lte('work_date', to)
    .order('work_date')
    .order('start_time', { nullsFirst: true })
  if (error) throw error
  return data as unknown as MyPublishedEntry[]
}

/** Ausências do funcionário a partir de uma data (inclui em andamento). */
export async function listMyAbsences(
  employeeId: string,
  from: string,
): Promise<Tables<'absences'>[]> {
  const { data, error } = await getSupabase()
    .from('absences')
    .select('*')
    .eq('employee_id', employeeId)
    .gte('end_date', from)
    .neq('status', 'cancelled')
    .order('start_date')
  if (error) throw error
  return data
}
