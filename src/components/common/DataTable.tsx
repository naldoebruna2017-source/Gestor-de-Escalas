import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'

import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { compareText } from '@/utils/text'

export type DataTableColumn<T> = {
  id: string
  header: string
  cell: (row: T) => ReactNode
  /** Valor usado na ordenação; sem ele a coluna não é ordenável. */
  sortValue?: (row: T) => string | number | null | undefined
  className?: string
  headerClassName?: string
}

type SortState = { id: string; direction: 'asc' | 'desc' }

type DataTableProps<T> = {
  rows: T[]
  columns: DataTableColumn<T>[]
  getRowId: (row: T) => string
  isLoading?: boolean
  /** Conteúdo exibido quando não há linhas. */
  empty: ReactNode
  initialSort?: SortState
  /** Ações por linha (última coluna). */
  rowActions?: (row: T) => ReactNode
  rowClassName?: (row: T) => string | undefined
  /** Representação compacta para telas pequenas. */
  renderMobileRow?: (row: T) => ReactNode
  caption?: string
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0
  if (a === null || a === undefined || a === '') return 1
  if (b === null || b === undefined || b === '') return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return compareText(String(a), String(b))
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  isLoading = false,
  empty,
  initialSort,
  rowActions,
  rowClassName,
  renderMobileRow,
  caption,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<SortState | undefined>(initialSort)

  const sortedRows = useMemo(() => {
    const column = sort ? columns.find((item) => item.id === sort.id) : undefined
    if (!sort || !column?.sortValue) return rows
    const getValue = column.sortValue
    const factor = sort.direction === 'asc' ? 1 : -1
    // Valores vazios sempre ao final, independentemente da direção.
    return [...rows].sort((a, b) => {
      const va = getValue(a)
      const vb = getValue(b)
      const emptyA = va === null || va === undefined || va === ''
      const emptyB = vb === null || vb === undefined || vb === ''
      if (emptyA || emptyB) return compareValues(va, vb)
      return compareValues(va, vb) * factor
    })
  }, [rows, columns, sort])

  function toggleSort(id: string) {
    setSort((current) =>
      current?.id === id
        ? { id, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { id, direction: 'asc' },
    )
  }

  if (isLoading) {
    return (
      <div className="space-y-2" role="status" aria-label="Carregando">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-11 w-full" />
        ))}
      </div>
    )
  }

  if (rows.length === 0) return <>{empty}</>

  return (
    <>
      <div className={cn(renderMobileRow && 'hidden md:block')}>
        <Table>
          {caption && <caption className="sr-only">{caption}</caption>}
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((column) => {
                const active = sort?.id === column.id
                const ariaSort = active
                  ? sort.direction === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : undefined
                return (
                  <TableHead
                    key={column.id}
                    className={column.headerClassName}
                    aria-sort={ariaSort}
                  >
                    {column.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column.id)}
                        className="-ml-1 inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        {column.header}
                        {active ? (
                          sort.direction === 'asc' ? (
                            <ArrowUp className="size-3.5" aria-hidden />
                          ) : (
                            <ArrowDown className="size-3.5" aria-hidden />
                          )
                        ) : (
                          <ArrowUpDown className="size-3.5 opacity-40" aria-hidden />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </TableHead>
                )
              })}
              {rowActions && (
                <TableHead className="w-12">
                  <span className="sr-only">Ações</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedRows.map((row) => (
              <TableRow key={getRowId(row)} className={rowClassName?.(row)}>
                {columns.map((column) => (
                  <TableCell key={column.id} className={column.className}>
                    {column.cell(row)}
                  </TableCell>
                ))}
                {rowActions && <TableCell className="text-right">{rowActions(row)}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {renderMobileRow && (
        <ul className="divide-y rounded-lg border md:hidden">
          {sortedRows.map((row) => (
            <li
              key={getRowId(row)}
              className={cn('flex items-start justify-between gap-3 p-3', rowClassName?.(row))}
            >
              <div className="min-w-0 flex-1">{renderMobileRow(row)}</div>
              {rowActions?.(row)}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
