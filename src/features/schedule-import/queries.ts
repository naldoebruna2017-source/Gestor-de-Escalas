import { useQuery } from '@tanstack/react-query'

import { useAppMutation } from '@/lib/mutations'
import { queryKeys } from '@/lib/query-keys'
import { listReportEntries } from '@/services/reports.service'
import {
  importScheduleEntries,
  type ImportMode,
  type ImportPayloadItem,
} from '@/services/schedule-import.service'
import type { RuleEntry } from '@/utils/schedule-rules'
import { addDaysIso } from '@/utils/week'

/**
 * Rascunho já gravado no intervalo importado (± 1 dia, para o descanso entre
 * jornadas e turnos que atravessam a meia-noite). Leitura paginada.
 */
export function useExistingDraft(range: { from: string; to: string } | null) {
  const from = range ? addDaysIso(range.from, -1) : ''
  const to = range ? addDaysIso(range.to, 1) : ''
  return useQuery({
    queryKey: [...queryKeys.schedules.all, 'import-existing', from, to],
    queryFn: async (): Promise<RuleEntry[]> =>
      (await listReportEntries('draft', from, to)).map((entry) => ({
        id: entry.id,
        employeeId: entry.employee_id,
        workDate: entry.work_date,
        entryType: entry.entry_type,
        startTime: entry.start_time,
        endTime: entry.end_time,
        breakMinutes: entry.break_minutes,
      })),
    enabled: Boolean(range),
    staleTime: 0,
  })
}

export function useImportSchedule() {
  return useAppMutation({
    mutationFn: ({ rows, mode }: { rows: ImportPayloadItem[]; mode: ImportMode }) =>
      importScheduleEntries(rows, mode),
    successMessage: (_variables, result) =>
      `${result.inserted} lançamento(s) importado(s) para o rascunho.`,
    invalidate: [queryKeys.schedules.all, ['reports'], queryKeys.dashboard.all],
    errorToast: false,
  })
}
