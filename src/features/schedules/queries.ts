import { useQuery } from '@tanstack/react-query'

import { useAppMutation } from '@/lib/mutations'
import { queryKeys } from '@/lib/query-keys'
import {
  copyPeriod,
  createEntries,
  createPeriod,
  deleteEntry,
  findPeriodContaining,
  getPeriodHistory,
  listEntriesInRange,
  publishPeriod,
  updateEntry,
  type ScheduleEntryInsert,
  type ScheduleEntryUpdate,
} from '@/services/schedules.service'
import {
  importScheduleEntries,
  type ImportMode,
  type ImportPayloadItem,
} from '@/services/schedule-import.service'
import { dispatchPush } from '@/services/push.service'
import { formatWeekRange } from '@/utils/week'

const ALL = [queryKeys.schedules.all]

export function usePeriodContaining(date: string | null) {
  return useQuery({
    queryKey: queryKeys.schedules.periodContaining(date ?? ''),
    queryFn: () => findPeriodContaining(date as string),
    enabled: Boolean(date),
  })
}

export function useEntriesInRange(from: string | null, to: string | null) {
  return useQuery({
    queryKey: queryKeys.schedules.entries(from ?? '', to ?? ''),
    queryFn: () => listEntriesInRange(from as string, to as string),
    enabled: Boolean(from && to),
  })
}

export function usePeriodHistory(periodId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.schedules.history(periodId ?? ''),
    queryFn: () => getPeriodHistory(periodId as string),
    enabled: Boolean(periodId) && enabled,
    staleTime: 0,
  })
}

export function useCreatePeriod() {
  return useAppMutation({
    mutationFn: ({ start, end }: { start: string; end: string }) => createPeriod(start, end),
    successMessage: ({ start, end }) => `Escala de ${formatWeekRange(start, end)} criada.`,
    invalidate: ALL,
  })
}

export function useCreateEntries() {
  return useAppMutation({
    mutationFn: (rows: ScheduleEntryInsert[]) => createEntries(rows),
    successMessage: (rows) =>
      rows.length > 1 ? `${rows.length} lançamentos adicionados.` : 'Lançamento adicionado.',
    invalidate: ALL,
    errorToast: false,
  })
}

/**
 * Lançamento em massa: grava vários funcionários × dias de uma vez pela mesma
 * RPC da importação (tudo ou nada, validada no banco).
 */
export function useBulkEntries() {
  return useAppMutation({
    mutationFn: ({ items, mode }: { items: ImportPayloadItem[]; mode: ImportMode }) =>
      importScheduleEntries(items, mode),
    successMessage: (_variables, result) =>
      result.skipped > 0
        ? `${result.inserted} lançamento(s) gravado(s); ${result.skipped} dia(s) já lançado(s) mantido(s).`
        : `${result.inserted} lançamento(s) gravado(s).`,
    invalidate: [queryKeys.schedules.all, ['reports'], queryKeys.dashboard.all],
    errorToast: false,
  })
}

export function useUpdateEntry() {
  return useAppMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ScheduleEntryUpdate }) =>
      updateEntry(id, patch),
    successMessage: 'Lançamento atualizado.',
    invalidate: ALL,
    errorToast: false,
  })
}

export function useDeleteEntry() {
  return useAppMutation({
    mutationFn: (id: string) => deleteEntry(id),
    successMessage: 'Lançamento removido.',
    invalidate: ALL,
  })
}

export function useCopyPeriod() {
  return useAppMutation({
    mutationFn: ({
      sourceId,
      targetId,
      replace,
    }: {
      sourceId: string
      targetId: string
      replace: boolean
    }) => copyPeriod(sourceId, targetId, replace),
    invalidate: ALL,
    errorToast: false,
  })
}

export function usePublishPeriod() {
  return useAppMutation({
    mutationFn: async (periodId: string) => {
      const result = await publishPeriod(periodId)
      dispatchPush()
      return result
    },
    successMessage: (_id, result) =>
      `Versão ${result.version} publicada. ${result.notified} funcionário(s) notificado(s).`,
    invalidate: ALL,
    errorToast: false,
  })
}
