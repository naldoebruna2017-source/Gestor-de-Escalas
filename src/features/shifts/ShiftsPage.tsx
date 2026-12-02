import { useMemo, useState } from 'react'
import { Archive, ArchiveRestore, Clock, Moon, Pencil, Plus } from 'lucide-react'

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
import { useBusinessSettings } from '@/features/settings/use-business-settings'
import { useArchiveShiftTemplate, useShiftTemplates } from '@/features/shifts/queries'
import { computeShiftMetrics } from '@/features/shifts/shift-metrics'
import { ShiftTemplateFormDialog } from '@/features/shifts/ShiftTemplateFormDialog'
import type { ShiftTemplateWithDepartment } from '@/services/shift-templates.service'
import { formatDuration, formatShiftRange, formatTime, timeToMinutes } from '@/utils/datetime'
import { matchesSearch } from '@/utils/text'

function ShiftName({ template }: { template: ShiftTemplateWithDepartment }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden
        className="size-2.5 shrink-0 rounded-full border border-border"
        style={{ backgroundColor: template.color ?? 'transparent' }}
      />
      <span className="truncate font-medium">{template.name}</span>
      {template.code && (
        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
          {template.code}
        </span>
      )}
    </div>
  )
}

function ShiftTags({ template }: { template: ShiftTemplateWithDepartment }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {template.deleted_at ? (
        <ArchivedBadge />
      ) : template.is_active ? (
        <Badge variant="success">Disponível</Badge>
      ) : (
        <Badge variant="outline" className="text-muted-foreground">
          Indisponível
        </Badge>
      )}
      {template.is_special && <Badge variant="special">Especial</Badge>}
    </div>
  )
}

function ShiftRange({ template }: { template: ShiftTemplateWithDepartment }) {
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      {formatShiftRange(template.start_time, template.end_time)}
      {template.is_overnight && (
        <Moon className="size-3.5 text-special" aria-label="Atravessa a meia-noite" />
      )}
    </span>
  )
}

export default function ShiftsPage() {
  const [showArchived, setShowArchived] = useState(false)
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState<{
    open: boolean
    template: ShiftTemplateWithDepartment | null
  }>({
    open: false,
    template: null,
  })
  const [archiveTarget, setArchiveTarget] = useState<ShiftTemplateWithDepartment | null>(null)

  const templates = useShiftTemplates(showArchived)
  const settings = useBusinessSettings()
  const archive = useArchiveShiftTemplate()

  const nightPeriod = settings.data
    ? { start: settings.data.night_period_start, end: settings.data.night_period_end }
    : undefined

  const rows = useMemo(
    () =>
      (templates.data ?? []).filter((template) =>
        matchesSearch(search, [template.name, template.code, template.department?.name]),
      ),
    [templates.data, search],
  )

  const metricsOf = (row: ShiftTemplateWithDepartment) =>
    computeShiftMetrics(
      formatTime(row.start_time),
      formatTime(row.end_time),
      row.break_minutes,
      nightPeriod,
    )

  const columns: DataTableColumn<ShiftTemplateWithDepartment>[] = [
    {
      id: 'name',
      header: 'Turno',
      sortValue: (row) => row.name,
      cell: (row) => <ShiftName template={row} />,
    },
    {
      id: 'time',
      header: 'Horário',
      sortValue: (row) => timeToMinutes(row.start_time),
      cell: (row) => <ShiftRange template={row} />,
    },
    {
      id: 'break',
      header: 'Intervalo',
      sortValue: (row) => row.break_minutes,
      headerClassName: 'text-right',
      className: 'text-right tabular-nums text-muted-foreground',
      cell: (row) => (row.break_minutes ? formatDuration(row.break_minutes) : '—'),
    },
    {
      id: 'net',
      header: 'Líquida',
      sortValue: (row) => metricsOf(row)?.netMinutes,
      headerClassName: 'text-right',
      className: 'text-right tabular-nums',
      cell: (row) => {
        const metrics = metricsOf(row)
        return metrics ? formatDuration(metrics.netMinutes) : '—'
      },
    },
    {
      id: 'night',
      header: 'Noturnas',
      sortValue: (row) => metricsOf(row)?.nightMinutes,
      headerClassName: 'text-right',
      className: 'text-right tabular-nums text-muted-foreground',
      cell: (row) => {
        const metrics = metricsOf(row)
        return metrics?.nightMinutes ? formatDuration(metrics.nightMinutes) : '—'
      },
    },
    {
      id: 'department',
      header: 'Setor',
      sortValue: (row) => row.department?.name,
      cell: (row) => (
        <span className="text-muted-foreground">{row.department?.name ?? 'Todos'}</span>
      ),
    },
    { id: 'status', header: 'Situação', cell: (row) => <ShiftTags template={row} /> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Turnos"
        description="Modelos de turno reutilizáveis na montagem da escala."
        actions={
          <Button onClick={() => setDialog({ open: true, template: null })}>
            <Plus aria-hidden />
            Novo turno
          </Button>
        }
      />

      <Card className="gap-4 py-4 sm:py-6">
        <CardContent className="space-y-4 px-4 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SearchInput value={search} onChange={setSearch} placeholder="Buscar turno" />
            <ArchivedToggle checked={showArchived} onCheckedChange={setShowArchived} />
          </div>

          {templates.error ? (
            <QueryErrorAlert error={templates.error} onRetry={() => templates.refetch()} />
          ) : (
            <DataTable
              rows={rows}
              columns={columns}
              getRowId={(row) => row.id}
              isLoading={templates.isPending}
              initialSort={{ id: 'time', direction: 'asc' }}
              caption="Modelos de turno"
              rowClassName={(row) => (row.deleted_at || !row.is_active ? 'opacity-60' : undefined)}
              empty={
                <EmptyState
                  icon={Clock}
                  title={search ? 'Nenhum turno encontrado' : 'Nenhum turno cadastrado'}
                  description={
                    search
                      ? 'Ajuste a busca.'
                      : 'Cadastre os turnos usuais, como Almoço, Tarde e Noite.'
                  }
                  action={
                    !search && (
                      <Button size="sm" onClick={() => setDialog({ open: true, template: null })}>
                        <Plus aria-hidden />
                        Cadastrar turno
                      </Button>
                    )
                  }
                />
              }
              renderMobileRow={(row) => {
                const metrics = metricsOf(row)
                return (
                  <div className="space-y-1.5">
                    <ShiftName template={row} />
                    <p className="text-xs text-muted-foreground">
                      <ShiftRange template={row} />
                      {metrics && <> · {formatDuration(metrics.netMinutes)} líquidas</>}
                    </p>
                    <ShiftTags template={row} />
                  </div>
                )
              }}
              rowActions={(row) => (
                <RowActions
                  label={row.name}
                  actions={[
                    {
                      label: 'Editar',
                      icon: Pencil,
                      onSelect: () => setDialog({ open: true, template: row }),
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

      <ShiftTemplateFormDialog
        open={dialog.open}
        template={dialog.template}
        onOpenChange={(open) => setDialog((state) => ({ ...state, open }))}
      />
      <ConfirmDialog
        open={archiveTarget !== null}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title="Arquivar turno?"
        description={
          <p>
            <strong className="text-foreground">{archiveTarget?.name}</strong> não poderá mais ser
            usado em novas escalas. Lançamentos já feitos mantêm seus horários.
          </p>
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
