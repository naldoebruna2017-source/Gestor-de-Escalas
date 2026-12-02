import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { DataTable, type DataTableColumn } from '@/components/common/DataTable'

type Row = { id: string; name: string; hours: number | null }

const rows: Row[] = [
  { id: '1', name: 'Érica', hours: 30 },
  { id: '2', name: 'Ana', hours: null },
  { id: '3', name: 'Bruno', hours: 44 },
]

const columns: DataTableColumn<Row>[] = [
  { id: 'name', header: 'Nome', sortValue: (row) => row.name, cell: (row) => row.name },
  { id: 'hours', header: 'Horas', sortValue: (row) => row.hours, cell: (row) => row.hours ?? '—' },
  { id: 'static', header: 'Fixo', cell: () => 'x' },
]

function names() {
  const body = screen.getAllByRole('rowgroup')[1] as HTMLElement
  return within(body)
    .getAllByRole('row')
    .map((row) => within(row).getAllByRole('cell')[0]?.textContent)
}

describe('DataTable', () => {
  it('ordena em português e alterna a direção', async () => {
    render(
      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(r) => r.id}
        empty="vazio"
        initialSort={{ id: 'name', direction: 'asc' }}
      />,
    )
    expect(names()).toEqual(['Ana', 'Bruno', 'Érica'])
    expect(screen.getByRole('columnheader', { name: /Nome/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    )

    await userEvent.click(screen.getByRole('button', { name: /Nome/ }))
    expect(names()).toEqual(['Érica', 'Bruno', 'Ana'])
    expect(screen.getByRole('columnheader', { name: /Nome/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    )
  })

  it('mantém valores vazios no final em qualquer direção', async () => {
    render(<DataTable rows={rows} columns={columns} getRowId={(r) => r.id} empty="vazio" />)
    await userEvent.click(screen.getByRole('button', { name: /Horas/ }))
    expect(names()).toEqual(['Érica', 'Bruno', 'Ana'])
    await userEvent.click(screen.getByRole('button', { name: /Horas/ }))
    expect(names()).toEqual(['Bruno', 'Érica', 'Ana'])
  })

  it('não oferece ordenação em colunas sem sortValue', () => {
    render(<DataTable rows={rows} columns={columns} getRowId={(r) => r.id} empty="vazio" />)
    expect(screen.queryByRole('button', { name: 'Fixo' })).not.toBeInTheDocument()
  })

  it('exibe estado vazio e carregamento', () => {
    const { rerender } = render(
      <DataTable rows={[]} columns={columns} getRowId={(r) => r.id} empty="Nada aqui" />,
    )
    expect(screen.getByText('Nada aqui')).toBeInTheDocument()
    rerender(
      <DataTable rows={[]} columns={columns} getRowId={(r) => r.id} empty="Nada aqui" isLoading />,
    )
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
  })
})
