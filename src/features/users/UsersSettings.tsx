import { useMemo, useState } from 'react'
import { KeyRound, Plus, ShieldCheck, UserCheck, UserCog, UserX, Users } from 'lucide-react'

import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/common/DataTable'
import { EmptyState } from '@/components/common/EmptyState'
import { QueryErrorAlert } from '@/components/common/QueryErrorAlert'
import { RowActions } from '@/components/common/RowActions'
import { SearchInput } from '@/components/common/SearchInput'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useAuth } from '@/features/auth/use-auth'
import { ChangeRoleDialog } from '@/features/users/ChangeRoleDialog'
import { CreateUserDialog } from '@/features/users/CreateUserDialog'
import { useSetUserActive, useUsers } from '@/features/users/queries'
import { RoleBadge } from '@/features/users/RoleBadge'
import { TemporaryPasswordDialog } from '@/features/users/TemporaryPasswordDialog'
import type { UserWithEmployee } from '@/services/users.service'
import { formatDate } from '@/utils/datetime'
import { matchesSearch } from '@/utils/text'

function linkedEmployee(user: UserWithEmployee) {
  return user.employees.find((employee) => !employee.deleted_at) ?? null
}

function StatusBadges({ user }: { user: UserWithEmployee }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {user.is_active ? (
        <Badge variant="success">Ativo</Badge>
      ) : (
        <Badge variant="dayOff">Desativado</Badge>
      )}
      {user.must_change_password && <Badge variant="warning">Troca de senha pendente</Badge>}
    </div>
  )
}

export function UsersSettings() {
  const { user: currentUser } = useAuth()
  const users = useUsers()
  const setActive = useSetUserActive()
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [roleTarget, setRoleTarget] = useState<UserWithEmployee | null>(null)
  const [passwordTarget, setPasswordTarget] = useState<UserWithEmployee | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<UserWithEmployee | null>(null)

  const rows = useMemo(
    () =>
      (users.data ?? []).filter((user) =>
        matchesSearch(search, [user.full_name, user.email, linkedEmployee(user)?.full_name]),
      ),
    [users.data, search],
  )

  const columns: DataTableColumn<UserWithEmployee>[] = [
    {
      id: 'name',
      header: 'Usuário',
      sortValue: (row) => row.full_name || row.email,
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium">
            {row.full_name || '—'}
            {row.id === currentUser?.id && (
              <span className="ml-2 text-xs font-normal text-muted-foreground">(você)</span>
            )}
          </p>
          <p className="truncate text-xs text-muted-foreground">{row.email}</p>
        </div>
      ),
    },
    {
      id: 'role',
      header: 'Papel',
      sortValue: (row) => row.role,
      cell: (row) => <RoleBadge role={row.role} />,
    },
    {
      id: 'employee',
      header: 'Funcionário',
      sortValue: (row) => linkedEmployee(row)?.full_name,
      cell: (row) => (
        <span className="text-muted-foreground">{linkedEmployee(row)?.full_name ?? '—'}</span>
      ),
    },
    { id: 'status', header: 'Situação', cell: (row) => <StatusBadges user={row} /> },
    {
      id: 'created',
      header: 'Criado em',
      sortValue: (row) => row.created_at,
      cell: (row) => (
        <span className="text-muted-foreground tabular-nums">{formatDate(row.created_at)}</span>
      ),
    },
  ]

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-special" aria-hidden />
          Usuários e acessos
        </CardTitle>
        <CardDescription>
          Logins do sistema e seus papéis. Restrito a administradores.
        </CardDescription>
        <CardAction>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden />
            Novo acesso
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nome ou email" />
        {users.error ? (
          <QueryErrorAlert error={users.error} onRetry={() => users.refetch()} />
        ) : (
          <DataTable
            rows={rows}
            columns={columns}
            getRowId={(row) => row.id}
            isLoading={users.isPending}
            initialSort={{ id: 'name', direction: 'asc' }}
            caption="Usuários"
            rowClassName={(row) => (row.is_active ? undefined : 'opacity-60')}
            empty={
              <EmptyState
                icon={Users}
                title={search ? 'Nenhum usuário encontrado' : 'Nenhum usuário'}
                description={search ? 'Ajuste a busca.' : undefined}
              />
            }
            renderMobileRow={(row) => (
              <div className="space-y-1.5">
                <p className="truncate text-sm font-medium">{row.full_name || row.email}</p>
                <p className="truncate text-xs text-muted-foreground">{row.email}</p>
                <div className="flex flex-wrap gap-1.5">
                  <RoleBadge role={row.role} />
                  <StatusBadges user={row} />
                </div>
              </div>
            )}
            rowActions={(row) => {
              const isSelf = row.id === currentUser?.id
              return (
                <RowActions
                  label={row.full_name || row.email || 'usuário'}
                  actions={[
                    {
                      label: 'Alterar papel',
                      icon: UserCog,
                      onSelect: () => setRoleTarget(row),
                      hidden: isSelf,
                    },
                    {
                      label: 'Senha temporária',
                      icon: KeyRound,
                      onSelect: () => setPasswordTarget(row),
                      hidden: isSelf,
                    },
                    {
                      label: row.is_active ? 'Desativar acesso' : 'Reativar acesso',
                      icon: row.is_active ? UserX : UserCheck,
                      destructive: row.is_active,
                      separatorBefore: true,
                      hidden: isSelf,
                      onSelect: () =>
                        row.is_active
                          ? setDeactivateTarget(row)
                          : setActive.mutate({ userId: row.id, isActive: true }),
                    },
                  ]}
                />
              )
            }}
          />
        )}
      </CardContent>

      <CreateUserDialog open={createOpen} onOpenChange={setCreateOpen} />
      <ChangeRoleDialog user={roleTarget} onOpenChange={(open) => !open && setRoleTarget(null)} />
      <TemporaryPasswordDialog
        user={passwordTarget}
        onOpenChange={(open) => !open && setPasswordTarget(null)}
      />
      <ConfirmDialog
        open={deactivateTarget !== null}
        onOpenChange={(open) => !open && setDeactivateTarget(null)}
        title="Desativar acesso?"
        description={
          <p>
            <strong className="text-foreground">
              {deactivateTarget?.full_name || deactivateTarget?.email}
            </strong>{' '}
            perderá imediatamente o acesso a todos os dados. O cadastro e o histórico são
            preservados e o acesso pode ser reativado.
          </p>
        }
        confirmLabel="Desativar"
        destructive
        onConfirm={async () => {
          if (deactivateTarget) {
            await setActive.mutateAsync({ userId: deactivateTarget.id, isActive: false })
          }
        }}
      />
    </Card>
  )
}
