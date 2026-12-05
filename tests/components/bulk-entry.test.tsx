import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { AppError } from '@/lib/errors'
import type { EmployeeWithRelations } from '@/services/employees.service'

import { renderWithProviders } from '../test-utils'
import { employeeFixture, templateFixture } from './schedule-fixtures'

const importScheduleEntries = vi.fn()
vi.mock('@/services/schedule-import.service', () => ({
  importScheduleEntries: (...args: unknown[]) => importScheduleEntries(...args),
}))

const { BulkEntryDialog } = await import('@/features/schedules/BulkEntryDialog')

const DATES = [
  '2026-12-07',
  '2026-12-08',
  '2026-12-09',
  '2026-12-10',
  '2026-12-11',
  '2026-12-12',
  '2026-12-13',
]

const bar = { id: 'd1', name: 'Bar' } as EmployeeWithRelations['department']
const EMPLOYEES = [
  employeeFixture('e1', 'Ana Lima', { department_id: 'd1', department: bar }),
  employeeFixture('e2', 'Bruno Reis', { department_id: 'd1', department: bar }),
  employeeFixture('e3', 'Carla Dias'),
] as EmployeeWithRelations[]

function renderDialog() {
  const onOpenChange = vi.fn()
  renderWithProviders(
    <BulkEntryDialog
      open
      onOpenChange={onOpenChange}
      employees={EMPLOYEES}
      dates={DATES}
      templates={[templateFixture]}
    />,
  )
  return onOpenChange
}

describe('BulkEntryDialog', () => {
  it('lança o mesmo horário para os funcionários e dias marcados', async () => {
    importScheduleEntries.mockResolvedValue({
      inserted: 4,
      removed: 0,
      skipped: 0,
      periodsCreated: 0,
      periodIds: [],
    })
    const user = userEvent.setup()
    const onOpenChange = renderDialog()

    expect(screen.getByRole('button', { name: 'Lançar' })).toBeDisabled()

    // Marca o setor Bar inteiro (Ana e Bruno), sem a Carla.
    await user.click(screen.getByRole('checkbox', { name: 'Marcar setor Bar' }))
    expect(screen.getByRole('checkbox', { name: /Carla Dias/ })).not.toBeChecked()

    const days = screen.getByRole('group', { name: 'Dias' })
    await user.click(within(days).getByRole('button', { name: '08/12/2026' }))
    await user.click(within(days).getByRole('button', { name: '09/12/2026' }))

    await user.type(screen.getByLabelText('Início'), '2120')
    await user.type(screen.getByLabelText('Término'), '0620')

    await user.click(screen.getByRole('button', { name: 'Lançar 4' }))

    await waitFor(() => expect(importScheduleEntries).toHaveBeenCalledTimes(1))
    const [items, mode] = importScheduleEntries.mock.calls[0] as [
      Array<Record<string, unknown>>,
      string,
    ]
    expect(mode).toBe('fill')
    expect(items).toHaveLength(4)
    expect(items.map((item) => `${String(item.employee_id)} ${String(item.work_date)}`)).toEqual([
      'e1 2026-12-08',
      'e1 2026-12-09',
      'e2 2026-12-08',
      'e2 2026-12-09',
    ])
    expect(items[0]).toMatchObject({
      row: 'Ana Lima',
      entry_type: 'work',
      start_time: '21:20',
      end_time: '06:20',
      break_minutes: 60,
    })
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it('lança Day Off substituindo os dias já lançados e mostra o erro do banco', async () => {
    importScheduleEntries.mockRejectedValueOnce(
      new AppError('Carla Dias (07/12/2026): turno sobreposto a outro lançamento do funcionário'),
    )
    const user = userEvent.setup()
    const onOpenChange = renderDialog()

    await user.type(screen.getByRole('searchbox', { name: 'Buscar funcionário' }), 'carla')
    expect(screen.queryByRole('checkbox', { name: /Ana Lima/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Marcar todos' }))
    await user.click(screen.getByRole('button', { name: 'Todos os dias' }))
    await user.click(screen.getByRole('radio', { name: 'Day Off' }))
    expect(screen.queryByLabelText('Início')).not.toBeInTheDocument()

    await user.click(screen.getByRole('combobox', { name: 'Dias que já têm lançamento' }))
    await user.click(await screen.findByRole('option', { name: 'Substituir pelo novo lançamento' }))

    await user.click(screen.getByRole('button', { name: 'Lançar 7' }))
    expect(
      await screen.findByText(/Carla Dias \(07\/12\/2026\): turno sobreposto/),
    ).toBeInTheDocument()
    const [items, mode] = importScheduleEntries.mock.calls.at(-1) as [
      Array<Record<string, unknown>>,
      string,
    ]
    expect(mode).toBe('replace')
    expect(items).toHaveLength(7)
    expect(
      items.every((item) => item.entry_type === 'bonus_day_off' && item.start_time === null),
    ).toBe(true)
    expect(onOpenChange).not.toHaveBeenCalled()
  })
})
