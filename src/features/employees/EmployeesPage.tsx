import { useMemo, useState } from 'react'
import { Archive, ArchiveRestore, KeyRound, Pencil, Plus, Users } from 'lucide-react'

import { ArchivedBadge } from '@/components/common/ArchivedBadge'
import { ArchivedToggle } from '@/components/common/ArchivedToggle'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/common/DataTable'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { QueryErrorAlert } from '@/components/common/QueryErrorAlert'
import { RowActions } from '@/components/common/RowActions'
import { SearchInput } from '@/components/common/SearchInput'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EMPLOYMENT_STATUS_META } from '@/features/employees/employee-labels'
import { EmployeeFormDialog } from '@/features/employees/EmployeeFormDialog'
import { useArchiveEmployee, useEmployees } from '@/features/employees/queries'
import { useDepartments } from '@/features/organization/queries'
import { EMPLOYMENT_STATUSES } from '@/schemas/employee.schema'
import type { EmployeeWithRelations } from '@/services/employees.service'
import type { EmploymentStatus } from '@/types/domain'
import { formatDuration } from '@/utils/datetime'
import { matchesSearch } from '@/utils/text'

function EmployeeName({ employee }: { employee: EmployeeWithRelations }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden
        className="size-2.5 shrink-0 rounded-full border border-border"
        style={{ backgroundColor: employee.color ?? 'transparent' }}
      />
      <div className="min-w-0">
        <p className="truncate font-medium">{employee.full_name}</p>
        {employee.display_name && (
          <p className="truncate text-xs text-muted-foreground">{employee.display_name}</p>
        )}
      </div>
      {employee.profile && (
        <Tooltip>
          <TooltipTrigger asChild>
            <KeyRound
              className={
                employee.profile.is_active
                  ? 'size-3.5 text-special'
                  : 'size-3.5 text-muted-foreground'
              }
              aria-label="Possui acesso ao sistema"
            />
          </TooltipTrigger>
          <TooltipContent>
            Acesso: {employee.profile.email}
            {!employee.profile.is_active && ' (desativado)'}
          </TooltipContent>
        </Tooltip>
      )}
      {employee.deleted_at && <ArchivedBadge />}
    </div>
  )
}

function StatusBadge({ status }: { status: EmploymentStatus }) {
  const meta = EMPLOYMENT_STATUS_META[status]
  return <Badge variant={meta.variant}>{meta.label}</Badge>
}

export default function EmployeesPage() {
  const [showArchived, setShowArchived] = useState(false)
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | EmploymentStatus>('all')
  const [dialog, setDialog] = useState<{ open: boolean; employee: EmployeeWithRelations | null }>({
    open: false,
    employee: null,
  })
  const [archiveTarget, setArchiveTarget] = useState<EmployeeWithRelations | null>(null)

  const employees = useEmployees(showArchived)
  const departments = useDepartments()
  const archive = useArchiveEmployee()

  const rows = useMemo(
    () =>
      (employees.data ?? []).filter(
        (employee) =>
          (departmentFilter === 'all' ||
            (departmentFilter === 'none'
              ? !employee.department_id
              : employee.department_id === departmentFilter)) &&
          (statusFilter === 'all' || employee.status === statusFilter) &&
          matchesSearch(search, [
            employee.full_name,
            employee.display_name,
            employee.registration_code,
            employee.establishment,
            employee.email,
            employee.position?.name,
          ]),
      ),
    [employees.data, departmentFilter, statusFilter, search],
  )

  const establishmentSuggestions = useMemo(
    () =>
      [
        ...new Set(
          (employees.data ?? [])
            .map((employee) => employee.establishment)
            .filter((name): name is string => Boolean(name)),
        ),
      ].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [employees.data],
  )

  const activeCount = (employees.data ?? []).filter(
    (employee) => !employee.deleted_at && employee.status === 'active',
  ).length
  const filtered = search !== '' || departmentFilter !== 'all' || statusFilter !== 'all'

  const columns: DataTableColumn<EmployeeWithRelations>[] = [
    {
      id: 'name',
      header: 'Funcionário',
      sortValue: (row) => row.full_name,
      cell: (row) => <EmployeeName employee={row} />,
    },
    {
      id: 'registration',
      header: 'Matrícula',
      sortValue: (row) => row.registration_code,
      cell: (row) => (
        <span className="text-muted-foreground tabular-nums">{row.registration_code ?? '—'}</span>
      ),
    },
    {
      id: 'establishment',
      header: 'Estabelecimento',
      sortValue: (row) => row.establishment,
      cell: (row) => <span className="text-muted-foreground">{row.establishment ?? '—'}</span>,
    },
    {
      id: 'department',
      header: 'Setor',
      sortValue: (row) => row.department?.name,
      cell: (row) => <span className="text-muted-foreground">{row.department?.name ?? '—'}</span>,
    },
    {
      id: 'position',
      header: 'Cargo',
      sortValue: (row) => row.position?.name,
      cell: (row) => <span className="text-muted-foreground">{row.position?.name ?? '—'}</span>,
    },
    {
      id: 'weekly',
      header: 'Carga semanal',
      sortValue: (row) => row.contract_weekly_minutes,
      headerClassName: 'text-right',
      className: 'text-right tabular-nums',
      cell: (row) => formatDuration(row.contract_weekly_minutes),
    },
    {
      id: 'status',
      header: 'Situação',
      sortValue: (row) => row.status,
      cell: (row) => <StatusBadge status={row.status} />,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Funcionários"
        description={
          employees.data
            ? `${activeCount} ativo(s) na equipe.`
            : 'Cadastro da equipe do estabelecimento.'
        }
        actions={
          <Button onClick={() => setDialog({ open: true, employee: null })}>
            <Plus aria-hidden />
            Novo funcionário
          </Button>
        }
      />

      <Card className="gap-4 py-4 sm:py-6">
        <CardContent className="space-y-4 px-4 sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
            <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center lg:flex-1">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Buscar nome, matrícula, cargo"
              />
              <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                <SelectTrigger className="sm:w-44" aria-label="Filtrar por setor">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os setores</SelectItem>
                  <SelectItem value="none">Sem setor</SelectItem>
                  {departments.data?.map((department) => (
                    <SelectItem key={department.id} value={department.id}>
                      {department.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}
              >
                <SelectTrigger className="sm:w-48" aria-label="Filtrar por situação">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as situações</SelectItem>
                  {EMPLOYMENT_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {EMPLOYMENT_STATUS_META[status].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="shrink-0">
              <ArchivedToggle checked={showArchived} onCheckedChange={setShowArchived} />
            </div>
          </div>

          {employees.error ? (
            <QueryErrorAlert error={employees.error} onRetry={() => employees.refetch()} />
          ) : (
            <DataTable
              rows={rows}
              columns={columns}
              getRowId={(row) => row.id}
              isLoading={employees.isPending}
              initialSort={{ id: 'name', direction: 'asc' }}
              caption="Funcionários"
              rowClassName={(row) => (row.deleted_at ? 'opacity-60' : undefined)}
              empty={
                <EmptyState
                  icon={Users}
                  title={
                    filtered ? 'Nenhum funcionário encontrado' : 'Nenhum funcionário cadastrado'
                  }
                  description={
                    filtered
                      ? 'Ajuste a busca ou os filtros.'
                      : 'Cadastre a equipe para começar a montar as escalas.'
                  }
                  action={
                    !filtered && (
                      <Button size="sm" onClick={() => setDialog({ open: true, employee: null })}>
                        <Plus aria-hidden />
                        Cadastrar funcionário
                      </Button>
                    )
                  }
                />
              }
              renderMobileRow={(row) => (
                <div className="space-y-1.5">
                  <EmployeeName employee={row} />
                  <p className="text-xs text-muted-foreground">
                    {[row.position?.name, row.department?.name, row.establishment]
                      .filter(Boolean)
                      .join(' · ') || 'Sem lotação'}
                    {' · '}
                    <span className="tabular-nums">
                      {formatDuration(row.contract_weekly_minutes)}/sem
                    </span>
                  </p>
                  <StatusBadge status={row.status} />
                </div>
              )}
              rowActions={(row) => (
                <RowActions
                  label={row.full_name}
                  actions={[
                    {
                      label: 'Editar',
                      icon: Pencil,
                      onSelect: () => setDialog({ open: true, employee: row }),
                      hidden: Boolean(row.deleted_at),
                    },
                    {
                      label: row.deleted_at ? 'Restaurar' : 'Arquivar',
                      icon: row.deleted_at ? ArchiveRestore : Archive,
                      destructive: !row.deleted_at,
                      separatorBefore: !row.deleted_at,
                      onSelect: () =>
                        row.deleted_at
                          ? archive.mutate({ id: row.id, archived: false })
                          : setArchiveTarget(row),
                    },
                  ]}
                />
              )}
            />
          )}
        </CardContent>
      </Card>

      <EmployeeFormDialog
        open={dialog.open}
        employee={dialog.employee}
        establishmentSuggestions={establishmentSuggestions}
        onOpenChange={(open) => setDialog((state) => ({ ...state, open }))}
      />
      <ConfirmDialog
        open={archiveTarget !== null}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title="Arquivar funcionário?"
        description={
          <div className="space-y-2">
            <p>
              <strong className="text-foreground">{archiveTarget?.full_name}</strong> sairá das
              listas e não poderá ser escalado. Escalas e histórico anteriores são preservados.
            </p>
            {archiveTarget?.profile?.is_active && (
              <p>
                O login vinculado continua ativo — para bloquear o acesso, desative-o em
                Configurações → Usuários.
              </p>
            )}
          </div>
        }
        confirmLabel="Arquivar"
        destructive
        onConfirm={async () => {
          if (archiveTarget) await archive.mutateAsync({ id: archiveTarget.id, archived: true })
        }}
      />
    </div>
  )
}
