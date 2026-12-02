import { useQuery } from '@tanstack/react-query'

import { useAppMutation } from '@/lib/mutations'
import { queryKeys } from '@/lib/query-keys'
import type { CreateUserFormOutput } from '@/schemas/user.schema'
import {
  createUser,
  listUsers,
  setTemporaryPassword,
  setUserActive,
  updateUserRole,
} from '@/services/users.service'
import type { AppRole } from '@/types/domain'
import { ROLE_LABELS } from '@/utils/schedule'

const KEYS = [queryKeys.users.all, queryKeys.employees.all]

export function useUsers(enabled = true) {
  return useQuery({ queryKey: queryKeys.users.all, queryFn: listUsers, enabled })
}

export function useUpdateUserRole() {
  return useAppMutation({
    mutationFn: ({ userId, role }: { userId: string; role: AppRole }) =>
      updateUserRole(userId, role),
    successMessage: ({ role }) => `Papel alterado para ${ROLE_LABELS[role]}.`,
    invalidate: KEYS,
    errorToast: false,
  })
}

export function useSetUserActive() {
  return useAppMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      setUserActive(userId, isActive),
    successMessage: ({ isActive }) => (isActive ? 'Acesso reativado.' : 'Acesso desativado.'),
    invalidate: KEYS,
  })
}

export function useCreateUser() {
  return useAppMutation({
    mutationFn: (values: CreateUserFormOutput) => createUser(values),
    successMessage: (values) =>
      values.mode === 'invite' ? `Convite enviado para ${values.email}.` : 'Usuário criado.',
    invalidate: KEYS,
    errorToast: false,
  })
}

export function useSetTemporaryPassword() {
  return useAppMutation({
    mutationFn: ({ userId, password }: { userId: string; password: string }) =>
      setTemporaryPassword(userId, password),
    successMessage: 'Senha temporária definida. O usuário deverá trocá-la no próximo acesso.',
    invalidate: KEYS,
    errorToast: false,
  })
}
