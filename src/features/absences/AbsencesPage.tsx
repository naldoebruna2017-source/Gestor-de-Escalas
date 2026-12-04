import { useMemo, useState } from 'react'
import { Ban, CalendarOff, Check, FileText, Pencil, Plus, X } from 'lucide-react'
import { toast } from 'sonner'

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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ABSENCE_STATUS_META, absenceTypeLabel } from '@/features/absences/absence-labels'
import { AbsenceFormDialog } from '@/features/absences/AbsenceFormDialog'
import { useAbsences, useSetAbsenceStatus } from '@/features/absences/queries'
import { ENTRY_CHIP_CLASSES } from '@/features/schedules/entry-styles'
import { toUserMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { ABSENCE_TYPES } from '@/schemas/absence.schema'
import { getDocumentUrl, type AbsenceWithEmployee } from '@/services/absences.service'
import type { AbsenceStatus, AbsenceType } from '@/types/domain'
import { formatDate, todayInAppZone } from '@/utils/datetime'
import { matchesSearch } from '@/utils/text'
import { addDaysIso, diffDaysIso } from '@/utils/week'

type RangeKey = 'current' | 'past90' | 'pastYear'
type StatusFilter = 'pending' | 'approved' | 'all'

function rangeFor(key: RangeKey, today: string): { from: string; to: string } {
  switch (key) {
    case 'current':
      return { from: today, to: addDaysIso(today, 730) }
    case 'past90':
      return { from: addDaysIso(today, -90), to: today }
    case 'pastYear':
      return { from: addDaysIso(today, -365), to: addDaysIso(today, 730) }
  }
}

function TypeChip({ type }: { type: AbsenceType }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-md border px-2 py-0.5 text-xs font-medium',
        ENTRY_CHIP_CLASSES[type],
      )}
    >
      {absenceTypeLabel(type)}
    </span>
  )
}

function StatusBadge({ status }: { status: AbsenceStatus }) {
  const meta = ABSENCE_STATUS_META[status]
  return (
    <Badge
      variant={meta.variant}
      className={meta.variant === 'outline' ? 'text-muted-foreground' : undefined}
    >
      {meta.label}
    </Badge>
  )
}

function PeriodLabel({ absence }: { absence: AbsenceWithEmployee }) {
  const days = diffDaysIso(absence.start_date, absence.end_date) + 1
  return (
    <span className="tabular-nums">
      {absence.start_date === absence.end_date
        ? formatDate(absence.start_date)
        : `${formatDate(absence.start_date)} a ${formatDate(absence.end_date)}`}
      <span className="text-muted-foreground"> · {days} dia(s)</span>
    </span>
  )
}

async function openDocument(path: string) {
  // Abre a aba ainda no clique (antes da chamada assíncrona) para não ser
  // bloqueada. Com 'noopener' o navegador devolveria null, então o vínculo é
  // cortado manualmente.
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  try {
    const url = await getDocumentUrl(path)
    if (tab) tab.location.href = url
    else window.location.assign(url)
  } catch (error) {
    tab?.close()
    toast.error(toUserMessage(error))
  }
}

export default function AbsencesPage() {
  const today = todayInAppZone()
  const [range, setRange] = useState<RangeKey>('current')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [typeFilter, setTypeFilter] = useState<'all' | AbsenceType>('all')
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState<{ open: boolean; absence: AbsenceWithEmployee | null }>({
    open: false,
    absence: null,
  })
  const [cancelTarget, setCancelTarget] = useState<AbsenceWithEmployee | null>(null)

  const { from, to } = rangeFor(range, today)
  const absences = useAbsences(from, to)
  const setStatus = useSetAbsenceStatus()

  const pendingCount = (absences.data ?? []).filter(
    (absence) => absence.status === 'pending',
  ).length

  const rows = useMemo(
    () =>
      (absences.data ?? []).filter(
        (absence) =>
          (statusFilter === 'all' || absence.status === statusFilter) &&
          (typeFilter === 'all' || absence.absence_type === typeFilter) &&
          matchesSearch(search, [
            absence.employee?.full_name,
            absence.employee?.display_name,
            absence.reason,
          ]),
      ),
    [absences.data, statusFilter, typeFilter, search],
  )

  const columns: DataTableColumn<AbsenceWithEmployee>[] = [
    {
      id: 'employee',
      header: 'Funcionário',
      sortValue: (row) => row.employee?.full_name,
      cell: (row) => <span className="font-medium">{row.employee?.full_name ?? '—'}</span>,
    },
    {
      id: 'type',
      header: 'Tipo',
      sortValue: (row) => row.absence_type,
      cell: (row) => <TypeChip type={row.absence_type} />,
    },
    {
      id: 'period',
      header: 'Período',
      sortValue: (row) => row.start_date,
      cell: (row) => <PeriodLabel absence={row} />,
    },
    {
      id: 'status',
      header: 'Situação',
      sortValue: (row) => row.status,
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      id: 'document',
      header: 'Comprovante',
      cell: (row) =>
        row.document_path ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openDocument(row.document_path as string)}
          >
            <FileText aria-hidden />
            Abrir
          </Button>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Folgas e ausências"
        description={
          pendingCount > 0
            ? `${pendingCount} pendente(s) de aprovação no período.`
            : 'Férias, atestados, folgas, banco de horas e faltas.'
        }
        actions={
          <Button onClick={() => setDialog({ open: true, absence: null })}>
            <Plus aria-hidden />
            Registrar ausência
          </Button>
        }
      />

      <Card className="gap-4 py-4 sm:py-6">
        <CardContent className="space-y-4 px-4 sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Tabs
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as StatusFilter)}
            >
              <TabsList>
                <TabsTrigger value="all">Todas</TabsTrigger>
                <TabsTrigger value="pending">
                  Pendentes
                  {pendingCount > 0 && (
                    <Badge variant="warning" className="ml-1 px-1.5">
                      {pendingCount}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="approved">Aprovadas</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <SearchInput value={search} onChange={setSearch} placeholder="Buscar funcionário" />
              <Select
                value={typeFilter}
                onValueChange={(value) => setTypeFilter(value as typeof typeFilter)}
              >
                <SelectTrigger className="sm:w-40" aria-label="Filtrar por tipo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os tipos</SelectItem>
                  {ABSENCE_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {absenceTypeLabel(type)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={range} onValueChange={(value) => setRange(value as RangeKey)}>
                <SelectTrigger className="sm:w-56" aria-label="Período">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="current">Em andamento e futuras</SelectItem>
                  <SelectItem value="past90">Últimos 90 dias</SelectItem>
                  <SelectItem value="pastYear">Último ano e futuras</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {absences.error ? (
            <QueryErrorAlert error={absences.error} onRetry={() => absences.refetch()} />
          ) : (
            <DataTable
              rows={rows}
              columns={columns}
              getRowId={(row) => row.id}
              isLoading={absences.isPending}
              initialSort={{ id: 'period', direction: 'asc' }}
              caption="Ausências"
              rowClassName={(row) =>
                row.status === 'cancelled' || row.status === 'rejected' ? 'opacity-60' : undefined
              }
              empty={
                <EmptyState
                  icon={CalendarOff}
                  title="Nenhuma ausência encontrada"
                  description="Ajuste os filtros ou registre uma nova ausência."
                />
              }
              renderMobileRow={(row) => (
                <div className="space-y-1.5">
                  <p className="truncate text-sm font-medium">{row.employee?.full_name ?? '—'}</p>
                  <p className="text-xs">
                    <PeriodLabel absence={row} />
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <TypeChip type={row.absence_type} />
                    <StatusBadge status={row.status} />
                    {row.document_path && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5"
                        onClick={() => openDocument(row.document_path as string)}
                      >
                        <FileText aria-hidden />
                        Comprovante
                      </Button>
                    )}
                  </div>
                </div>
              )}
              rowActions={(row) => {
                const name = row.employee?.full_name ?? 'ausência'
                return (
                  <RowActions
                    label={name}
                    actions={[
                      {
                        label: 'Aprovar',
                        icon: Check,
                        hidden: row.status !== 'pending',
                        onSelect: () => setStatus.mutate({ id: row.id, status: 'approved' }),
                      },
                      {
                        label: 'Recusar',
                        icon: X,
                        hidden: row.status !== 'pending',
                        onSelect: () => setStatus.mutate({ id: row.id, status: 'rejected' }),
                      },
                      {
                        label: 'Editar',
                        icon: Pencil,
                        hidden: row.status === 'cancelled' || row.status === 'rejected',
                        onSelect: () => setDialog({ open: true, absence: row }),
                      },
                      {
                        label: 'Cancelar ausência',
                        icon: Ban,
                        destructive: true,
                        separatorBefore: true,
                        hidden: row.status === 'cancelled' || row.status === 'rejected',
                        onSelect: () => setCancelTarget(row),
                      },
                    ]}
                  />
                )
              }}
            />
          )}
        </CardContent>
      </Card>

      <AbsenceFormDialog
        open={dialog.open}
        absence={dialog.absence}
        onOpenChange={(open) => setDialog((state) => ({ ...state, open }))}
      />
      <ConfirmDialog
        open={cancelTarget !== null}
        onOpenChange={(open) => !open && setCancelTarget(null)}
        title="Cancelar ausência?"
        description={
          <p>
            {cancelTarget && (
              <>
                {absenceTypeLabel(cancelTarget.absence_type)} de{' '}
                <strong className="text-foreground">{cancelTarget.employee?.full_name}</strong> (
                {formatDate(cancelTarget.start_date)} a {formatDate(cancelTarget.end_date)}) será
                cancelada. O funcionário será notificado e o registro permanece no histórico.
              </>
            )}
          </p>
        }
        confirmLabel="Cancelar ausência"
        destructive
        onConfirm={async () => {
          if (cancelTarget)
            await setStatus.mutateAsync({ id: cancelTarget.id, status: 'cancelled' })
        }}
      />
    </div>
  )
}
