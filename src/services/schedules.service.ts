import { AppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase'
import { ensureAffected } from '@/services/service-utils'
import type { Database, Tables, TablesInsert, TablesUpdate } from '@/types/database.types'

export type SchedulePeriod = Tables<'schedule_periods'>
export type ScheduleEntry = Tables<'schedule_entries'>
export type ScheduleEntryInsert = TablesInsert<'schedule_entries'>
export type ScheduleEntryUpdate = TablesUpdate<'schedule_entries'>
export type ScheduleHistoryEvent =
  Database['public']['Functions']['get_schedule_period_history']['Returns'][number]

export type CopyResult = {
  copied: number
  removed: number
  skipped: Array<{ employee: string; date: string; reason: string }>
}

export type PublishResult = { version: number; entries: number; notified: number }

/** Período (não removido) que contém a data, se houver. */
export async function findPeriodContaining(date: string): Promise<SchedulePeriod | null> {
  const { data, error } = await getSupabase()
    .from('schedule_periods')
    .select('*')
    .lte('start_date', date)
    .gte('end_date', date)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function createPeriod(startDate: string, endDate: string): Promise<SchedulePeriod> {
  const { data, error } = await getSupabase()
    .from('schedule_periods')
    .insert({ start_date: startDate, end_date: endDate })
    .select()
    .single()
  if (error) throw error
  return data
}

/**
 * Lançamentos do rascunho entre duas datas (inclusive), de qualquer período
 * ATIVO — períodos removidos logicamente são ignorados.
 */
export async function listEntriesInRange(from: string, to: string): Promise<ScheduleEntry[]> {
  const { data, error } = await getSupabase()
    .from('schedule_entries')
    .select('*, period:schedule_periods!inner(deleted_at)')
    .is('period.deleted_at', null)
    .gte('work_date', from)
    .lte('work_date', to)
    .order('work_date')
    .order('start_time', { nullsFirst: true })
  if (error) throw error
  return data.map(({ period: _period, ...entry }) => entry as ScheduleEntry)
}

/** Insere vários lançamentos em uma única instrução (tudo ou nada). */
export async function createEntries(rows: ScheduleEntryInsert[]): Promise<void> {
  if (rows.length === 0) return
  const { error } = await getSupabase().from('schedule_entries').insert(rows)
  if (error) throw error
}

export async function updateEntry(id: string, patch: ScheduleEntryUpdate): Promise<void> {
  const { data, error } = await getSupabase()
    .from('schedule_entries')
    .update(patch)
    .eq('id', id)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}

export async function deleteEntry(id: string): Promise<void> {
  const { data, error } = await getSupabase()
    .from('schedule_entries')
    .delete()
    .eq('id', id)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}

export async function copyPeriod(
  sourcePeriodId: string,
  targetPeriodId: string,
  replace: boolean,
): Promise<CopyResult> {
  const { data, error } = await getSupabase().rpc('copy_schedule_period', {
    p_source_period_id: sourcePeriodId,
    p_target_period_id: targetPeriodId,
    p_replace: replace,
  })
  if (error) throw error
  if (!data || typeof data !== 'object')
    throw new AppError('Resposta inesperada ao copiar a escala.')
  return data as unknown as CopyResult
}

export async function publishPeriod(periodId: string): Promise<PublishResult> {
  const { data, error } = await getSupabase().rpc('publish_schedule_period', {
    p_period_id: periodId,
  })
  if (error) throw error
  if (!data || typeof data !== 'object')
    throw new AppError('Resposta inesperada ao publicar a escala.')
  return data as unknown as PublishResult
}

export async function getPeriodHistory(periodId: string): Promise<ScheduleHistoryEvent[]> {
  const { data, error } = await getSupabase().rpc('get_schedule_period_history', {
    p_period_id: periodId,
    p_limit: 200,
  })
  if (error) throw error
  return data ?? []
}
