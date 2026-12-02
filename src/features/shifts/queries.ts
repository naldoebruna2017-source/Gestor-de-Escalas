import { useQuery } from '@tanstack/react-query'

import { useAppMutation } from '@/lib/mutations'
import { queryKeys } from '@/lib/query-keys'
import type { ShiftTemplateFormOutput } from '@/schemas/shift-template.schema'
import {
  createShiftTemplate,
  listShiftTemplates,
  setShiftTemplateArchived,
  updateShiftTemplate,
} from '@/services/shift-templates.service'

export function useShiftTemplates(includeArchived = false) {
  return useQuery({
    queryKey: queryKeys.shiftTemplates.list(includeArchived),
    queryFn: () => listShiftTemplates(includeArchived),
  })
}

export function useSaveShiftTemplate() {
  return useAppMutation({
    mutationFn: ({ id, values }: { id?: string; values: ShiftTemplateFormOutput }) =>
      id ? updateShiftTemplate(id, values) : createShiftTemplate(values),
    successMessage: ({ id }) => (id ? 'Turno atualizado.' : 'Turno criado.'),
    invalidate: [queryKeys.shiftTemplates.all],
    errorToast: false,
  })
}

export function useArchiveShiftTemplate() {
  return useAppMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      setShiftTemplateArchived(id, archived),
    successMessage: ({ archived }) => (archived ? 'Turno arquivado.' : 'Turno restaurado.'),
    invalidate: [queryKeys.shiftTemplates.all],
  })
}
