import { useQuery } from '@tanstack/react-query'

import { useAppMutation } from '@/lib/mutations'
import { queryKeys } from '@/lib/query-keys'
import type { EmployeeFormOutput } from '@/schemas/employee.schema'
import {
  createEmployee,
  listEmployees,
  setEmployeeArchived,
  updateEmployee,
} from '@/services/employees.service'

const KEYS = [queryKeys.employees.all, queryKeys.users.all]

export function useEmployees(includeArchived = false) {
  return useQuery({
    queryKey: queryKeys.employees.list(includeArchived),
    queryFn: () => listEmployees(includeArchived),
  })
}

export function useSaveEmployee() {
  return useAppMutation({
    mutationFn: ({ id, values }: { id?: string; values: EmployeeFormOutput }) =>
      id ? updateEmployee(id, values) : createEmployee(values),
    successMessage: ({ id }) => (id ? 'Funcionário atualizado.' : 'Funcionário cadastrado.'),
    invalidate: KEYS,
    errorToast: false,
  })
}

export function useArchiveEmployee() {
  return useAppMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      setEmployeeArchived(id, archived),
    successMessage: ({ archived }) =>
      archived ? 'Funcionário arquivado.' : 'Funcionário restaurado.',
    invalidate: KEYS,
  })
}
