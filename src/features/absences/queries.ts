import { useQuery } from '@tanstack/react-query'

import { toUserMessage } from '@/lib/errors'
import { useAppMutation } from '@/lib/mutations'
import { queryKeys } from '@/lib/query-keys'
import {
  attachDocument,
  createAbsence,
  listAbsences,
  listApprovedAbsences,
  setAbsenceStatus,
  updateAbsence,
} from '@/services/absences.service'
import { dispatchPush } from '@/services/push.service'
import type { Tables, TablesInsert, TablesUpdate } from '@/types/database.types'
import type { AbsenceStatus } from '@/types/domain'

const KEYS = [queryKeys.absences.all, queryKeys.dashboard.all]

export function useAbsences(from: string, to: string) {
  return useQuery({
    queryKey: queryKeys.absences.list(from, to),
    queryFn: () => listAbsences(from, to),
  })
}

export function useApprovedAbsences(from: string | null, to: string | null) {
  return useQuery({
    queryKey: queryKeys.absences.approvedInRange(from ?? '', to ?? ''),
    queryFn: () => listApprovedAbsences(from as string, to as string),
    enabled: Boolean(from && to),
  })
}

/** Cria ou atualiza a ausência e, se houver, envia o comprovante. */
export function useSaveAbsence() {
  return useAppMutation({
    mutationFn: async ({
      id,
      row,
      file,
      current,
    }: {
      id?: string
      row: TablesInsert<'absences'> | TablesUpdate<'absences'>
      file?: File | null
      current?: Pick<Tables<'absences'>, 'id' | 'employee_id' | 'document_path'>
    }) => {
      let target: Pick<Tables<'absences'>, 'id' | 'employee_id' | 'document_path'>
      if (id) {
        await updateAbsence(id, row as TablesUpdate<'absences'>)
        target = {
          id,
          employee_id: (row.employee_id as string | undefined) ?? (current?.employee_id as string),
          document_path: current?.document_path ?? null,
        }
      } else {
        target = await createAbsence(row as TablesInsert<'absences'>)
      }
      dispatchPush()
      // Falha no comprovante não desfaz a ausência já gravada: é informada à parte.
      if (file) {
        try {
          await attachDocument(target, file)
        } catch (error) {
          return { documentError: toUserMessage(error, 'Não foi possível enviar o comprovante.') }
        }
      }
      return { documentError: null as string | null }
    },
    successMessage: ({ id }) => (id ? 'Ausência atualizada.' : 'Ausência registrada.'),
    invalidate: KEYS,
    errorToast: false,
  })
}

export function useSetAbsenceStatus() {
  const messages: Record<AbsenceStatus, string> = {
    approved: 'Ausência aprovada.',
    rejected: 'Ausência recusada.',
    cancelled: 'Ausência cancelada.',
    pending: 'Ausência reaberta.',
  }
  return useAppMutation({
    mutationFn: async ({ id, status }: { id: string; status: AbsenceStatus }) => {
      const result = await setAbsenceStatus(id, status)
      dispatchPush()
      return result
    },
    successMessage: ({ status }) => messages[status],
    invalidate: KEYS,
  })
}
