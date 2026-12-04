import { fetchAllPages } from '@/lib/pagination'
import { getSupabase } from '@/lib/supabase'
import type { ScheduleEntryType } from '@/types/domain'

export type ReportSource = 'published' | 'draft'

/** Campos comuns às escalas publicada e rascunho usados nos relatórios. */
export type ReportEntry = {
  id: string
  employee_id: string
  work_date: string
  entry_type: ScheduleEntryType
  start_time: string | null
  end_time: string | null
  break_minutes: number
}

const COLUMNS = 'id, employee_id, work_date, entry_type, start_time, end_time, break_minutes'

/**
 * Lançamentos entre duas datas (inclusive), de todas as páginas.
 * - publicada: versão vigente de cada período publicado;
 * - rascunho: lançamentos de períodos ativos (não removidos).
 */
export async function listReportEntries(
  source: ReportSource,
  from: string,
  to: string,
): Promise<ReportEntry[]> {
  const supabase = getSupabase()
  if (source === 'published') {
    return fetchAllPages<ReportEntry>((start, end) =>
      supabase
        .from('published_schedule_entries')
        .select(COLUMNS)
        .gte('work_date', from)
        .lte('work_date', to)
        .order('work_date')
        .order('id')
        .range(start, end),
    )
  }
  const rows = await fetchAllPages<ReportEntry & { period: unknown }>((start, end) =>
    supabase
      .from('schedule_entries')
      .select(`${COLUMNS}, period:schedule_periods!inner(deleted_at)`)
      .is('period.deleted_at', null)
      .gte('work_date', from)
      .lte('work_date', to)
      .order('work_date')
      .order('id')
      .range(start, end),
  )
  return rows.map(({ period: _period, ...entry }) => entry)
}
