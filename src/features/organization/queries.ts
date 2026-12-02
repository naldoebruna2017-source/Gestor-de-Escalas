import { useQuery } from '@tanstack/react-query'

import { useAppMutation } from '@/lib/mutations'
import { queryKeys } from '@/lib/query-keys'
import type { DepartmentFormOutput, PositionFormOutput } from '@/schemas/department.schema'
import {
  createDepartment,
  createPosition,
  listDepartments,
  listPositions,
  setDepartmentArchived,
  setPositionArchived,
  updateDepartment,
  updatePosition,
} from '@/services/departments.service'

/** Nomes de setor/cargo aparecem embutidos em funcionários e turnos. */
const DEPENDENT_KEYS = [
  queryKeys.departments.all,
  queryKeys.positions.all,
  queryKeys.employees.all,
  queryKeys.shiftTemplates.all,
]

export function useDepartments(includeArchived = false) {
  return useQuery({
    queryKey: queryKeys.departments.list(includeArchived),
    queryFn: () => listDepartments(includeArchived),
  })
}

export function usePositions(includeArchived = false) {
  return useQuery({
    queryKey: queryKeys.positions.list(includeArchived),
    queryFn: () => listPositions(includeArchived),
  })
}

export function useSaveDepartment() {
  return useAppMutation({
    mutationFn: ({ id, values }: { id?: string; values: DepartmentFormOutput }) =>
      id ? updateDepartment(id, values) : createDepartment(values).then(() => undefined),
    successMessage: ({ id }) => (id ? 'Setor atualizado.' : 'Setor criado.'),
    invalidate: DEPENDENT_KEYS,
    errorToast: false,
  })
}

export function useArchiveDepartment() {
  return useAppMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      setDepartmentArchived(id, archived),
    successMessage: ({ archived }) => (archived ? 'Setor arquivado.' : 'Setor restaurado.'),
    invalidate: DEPENDENT_KEYS,
  })
}

export function useSavePosition() {
  return useAppMutation({
    mutationFn: ({ id, values }: { id?: string; values: PositionFormOutput }) =>
      id ? updatePosition(id, values) : createPosition(values),
    successMessage: ({ id }) => (id ? 'Cargo atualizado.' : 'Cargo criado.'),
    invalidate: DEPENDENT_KEYS,
    errorToast: false,
  })
}

export function useArchivePosition() {
  return useAppMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      setPositionArchived(id, archived),
    successMessage: ({ archived }) => (archived ? 'Cargo arquivado.' : 'Cargo restaurado.'),
    invalidate: DEPENDENT_KEYS,
  })
}
