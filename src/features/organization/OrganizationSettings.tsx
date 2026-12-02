import { useState } from 'react'
import { Archive, ArchiveRestore, Briefcase, Building2, Pencil, Plus } from 'lucide-react'

import { ArchivedBadge } from '@/components/common/ArchivedBadge'
import { ArchivedToggle } from '@/components/common/ArchivedToggle'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/common/DataTable'
import { EmptyState } from '@/components/common/EmptyState'
import { QueryErrorAlert } from '@/components/common/QueryErrorAlert'
import { RowActions } from '@/components/common/RowActions'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { DepartmentFormDialog } from '@/features/organization/DepartmentFormDialog'
import { PositionFormDialog } from '@/features/organization/PositionFormDialog'
import {
  useArchiveDepartment,
  useArchivePosition,
  useDepartments,
  usePositions,
} from '@/features/organization/queries'
import type { Department, Position } from '@/services/departments.service'

type ArchiveTarget =
  { kind: 'department'; item: Department } | { kind: 'position'; item: Position } | null

export function OrganizationSettings() {
  const [showArchived, setShowArchived] = useState(false)
  const departments = useDepartments(showArchived)
  const positions = usePositions(showArchived)
  const archiveDepartment = useArchiveDepartment()
  const archivePosition = useArchivePosition()

  const [departmentDialog, setDepartmentDialog] = useState<{
    open: boolean
    item: Department | null
  }>({
    open: false,
    item: null,
  })
  const [positionDialog, setPositionDialog] = useState<{ open: boolean; item: Position | null }>({
    open: false,
    item: null,
  })
  const [archiveTarget, setArchiveTarget] = useState<ArchiveTarget>(null)

  const departmentColumns: DataTableColumn<Department>[] = [
    {
      id: 'name',
      header: 'Setor',
      sortValue: (row) => row.name,
      cell: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-medium">{row.name}</span>
          {row.deleted_at && <ArchivedBadge />}
        </div>
      ),
    },
    {
      id: 'description',
      header: 'Descrição',
      cell: (row) => (
        <span className="line-clamp-1 whitespace-normal text-muted-foreground">
          {row.description ?? '—'}
        </span>
      ),
    },
  ]

  const positionColumns: DataTableColumn<Position>[] = [
    {
      id: 'name',
      header: 'Cargo',
      sortValue: (row) => row.name,
      cell: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-medium">{row.name}</span>
          {row.deleted_at && <ArchivedBadge />}
        </div>
      ),
    },
    {
      id: 'department',
      header: 'Setor',
      sortValue: (row) => row.department?.name,
      cell: (row) => (
        <span className="text-muted-foreground">{row.department?.name ?? 'Qualquer'}</span>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ArchivedToggle checked={showArchived} onCheckedChange={setShowArchived} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="gap-4">
          <CardHeader>
            <CardTitle>Setores</CardTitle>
            <CardDescription>Áreas de trabalho do estabelecimento.</CardDescription>
            <CardAction>
              <Button size="sm" onClick={() => setDepartmentDialog({ open: true, item: null })}>
                <Plus aria-hidden />
                Novo setor
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {departments.error ? (
              <QueryErrorAlert error={departments.error} onRetry={() => departments.refetch()} />
            ) : (
              <DataTable
                rows={departments.data ?? []}
                columns={departmentColumns}
                getRowId={(row) => row.id}
                isLoading={departments.isPending}
                initialSort={{ id: 'name', direction: 'asc' }}
                caption="Setores"
                rowClassName={(row) => (row.deleted_at ? 'opacity-60' : undefined)}
                empty={
                  <EmptyState
                    icon={Building2}
                    title="Nenhum setor cadastrado"
                    description="Cadastre setores como Salão, Cozinha e Bar."
                  />
                }
                rowActions={(row) => (
                  <RowActions
                    label={row.name}
                    actions={[
                      {
                        label: 'Editar',
                        icon: Pencil,
                        onSelect: () => setDepartmentDialog({ open: true, item: row }),
                        hidden: Boolean(row.deleted_at),
                      },
                      {
                        label: row.deleted_at ? 'Restaurar' : 'Arquivar',
                        icon: row.deleted_at ? ArchiveRestore : Archive,
                        destructive: !row.deleted_at,
                        separatorBefore: !row.deleted_at,
                        onSelect: () =>
                          row.deleted_at
                            ? archiveDepartment.mutate({ id: row.id, archived: false })
                            : setArchiveTarget({ kind: 'department', item: row }),
                      },
                    ]}
                  />
                )}
              />
            )}
          </CardContent>
        </Card>

        <Card className="gap-4">
          <CardHeader>
            <CardTitle>Cargos</CardTitle>
            <CardDescription>Funções exercidas pelos funcionários.</CardDescription>
            <CardAction>
              <Button size="sm" onClick={() => setPositionDialog({ open: true, item: null })}>
                <Plus aria-hidden />
                Novo cargo
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {positions.error ? (
              <QueryErrorAlert error={positions.error} onRetry={() => positions.refetch()} />
            ) : (
              <DataTable
                rows={positions.data ?? []}
                columns={positionColumns}
                getRowId={(row) => row.id}
                isLoading={positions.isPending}
                initialSort={{ id: 'name', direction: 'asc' }}
                caption="Cargos"
                rowClassName={(row) => (row.deleted_at ? 'opacity-60' : undefined)}
                empty={
                  <EmptyState
                    icon={Briefcase}
                    title="Nenhum cargo cadastrado"
                    description="Cadastre cargos como Garçom, Bartender e Cozinheiro."
                  />
                }
                rowActions={(row) => (
                  <RowActions
                    label={row.name}
                    actions={[
                      {
                        label: 'Editar',
                        icon: Pencil,
                        onSelect: () => setPositionDialog({ open: true, item: row }),
                        hidden: Boolean(row.deleted_at),
                      },
                      {
                        label: row.deleted_at ? 'Restaurar' : 'Arquivar',
                        icon: row.deleted_at ? ArchiveRestore : Archive,
                        destructive: !row.deleted_at,
                        separatorBefore: !row.deleted_at,
                        onSelect: () =>
                          row.deleted_at
                            ? archivePosition.mutate({ id: row.id, archived: false })
                            : setArchiveTarget({ kind: 'position', item: row }),
                      },
                    ]}
                  />
                )}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <DepartmentFormDialog
        open={departmentDialog.open}
        department={departmentDialog.item}
        onOpenChange={(open) => setDepartmentDialog((state) => ({ ...state, open }))}
      />
      <PositionFormDialog
        open={positionDialog.open}
        position={positionDialog.item}
        onOpenChange={(open) => setPositionDialog((state) => ({ ...state, open }))}
      />
      <ConfirmDialog
        open={archiveTarget !== null}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={archiveTarget?.kind === 'department' ? 'Arquivar setor?' : 'Arquivar cargo?'}
        description={
          <p>
            <strong className="text-foreground">{archiveTarget?.item.name}</strong> deixará de
            aparecer nas listas e formulários. O histórico é preservado e o registro pode ser
            restaurado depois.
          </p>
        }
        confirmLabel="Arquivar"
        destructive
        onConfirm={async () => {
          if (!archiveTarget) return
          if (archiveTarget.kind === 'department') {
            await archiveDepartment.mutateAsync({ id: archiveTarget.item.id, archived: true })
          } else {
            await archivePosition.mutateAsync({ id: archiveTarget.item.id, archived: true })
          }
        }}
      />
    </div>
  )
}
