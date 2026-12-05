import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '../test-utils'
import { employeeFixture, settingsFixture } from './schedule-fixtures'

const listReportEntries = vi.fn()
vi.mock('@/services/reports.service', () => ({
  listReportEntries: (...args: unknown[]) => listReportEntries(...args),
}))
vi.mock('@/services/absences.service', () => ({
  listApprovedAbsences: vi.fn().mockResolvedValue([
    {
      id: 'v',
      employee_id: 'e2',
      absence_type: 'vacation',
      start_date: '2026-11-09',
      end_date: '2026-11-13',
      status: 'approved',
    },
  ]),
}))
vi.mock('@/services/employees.service', () => ({
  listEmployees: vi.fn().mockResolvedValue([
    employeeFixture('e1', 'Ana Lima', {
      department_id: 'd1',
      department: { id: 'd1', name: 'Bar', deleted_at: null },
    }),
    employeeFixture('e2', 'Bruno Reis', { contract_weekly_minutes: 1800 }),
  ]),
}))
vi.mock('@/services/departments.service', () => ({
  listDepartments: vi.fn().mockResolvedValue([{ id: 'd1', name: 'Bar', deleted_at: null }]),
}))
vi.mock('@/services/business-settings.service', () => ({
  fetchBusinessSettings: vi.fn().mockResolvedValue(settingsFixture),
}))
const downloadCsv = vi.fn()
vi.mock('@/utils/csv', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/csv')>()),
  downloadCsv: (...args: unknown[]) => downloadCsv(...args),
}))

const { default: ReportsPage } = await import('@/features/reports/ReportsPage')

const entry = (
  id: string,
  employee: string,
  date: string,
  start: string,
  end: string,
  breakMinutes = 60,
) => ({
  id,
  employee_id: employee,
  work_date: date,
  entry_type: 'work',
  start_time: start,
  end_time: end,
  break_minutes: breakMinutes,
})

async function setRange(from: string, to: string) {
  const start = screen.getByLabelText('Início')
  const end = screen.getByLabelText('Término')
  await userEvent.clear(start)
  await userEvent.type(start, from)
  await userEvent.clear(end)
  await userEvent.type(end, to)
}

describe('ReportsPage', () => {
  beforeEach(() => {
    listReportEntries.mockImplementation(async () => [
      entry('1', 'e1', '2026-11-02', '18:00:00', '02:00:00'), // 7h, 4h noturnas
      entry('2', 'e1', '2026-11-08', '10:00:00', '20:00:00'), // domingo, 9h, > jornada
    ])
  })

  it('gera o relatório do período com totais, saldo e ausências', async () => {
    renderWithProviders(<ReportsPage />)
    await setRange('02112026', '15112026')

    const table = await screen.findByRole('table', {
      name: 'Relatório de jornadas por funcionário',
    })
    expect(listReportEntries).toHaveBeenLastCalledWith('published', '2026-11-01', '2026-11-15')

    const ana = within(table)
      .getByRole('rowheader', { name: /Ana Lima/ })
      .closest('tr') as HTMLElement
    const anaCells = within(ana)
      .getAllByRole('cell')
      .map((cell) => cell.textContent)
    expect(anaCells.slice(0, 7)).toEqual(['2', '16h', '88h', '−72h', '4h', '1', '1'])

    const bruno = within(table)
      .getByRole('rowheader', { name: /Bruno Reis/ })
      .closest('tr') as HTMLElement
    expect(within(bruno).getAllByRole('cell')[9]?.textContent).toBe('5') // férias aprovadas (dias)

    expect(
      screen.getByText('Jornadas de 02/11/2026 a 15/11/2026 · escala publicada'),
    ).toBeInTheDocument()
  })

  it('valida o período antes de consultar', async () => {
    renderWithProviders(<ReportsPage />)
    await setRange('15112026', '02112026')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A data final deve ser igual ou posterior à inicial.',
    )
    await setRange('01012026', '01062026')
    expect(screen.getByRole('alert')).toHaveTextContent('O período máximo é de 92 dias.')
  })

  it('usa o rascunho quando selecionado e exporta CSV', async () => {
    renderWithProviders(<ReportsPage />)
    await setRange('02112026', '15112026')
    await screen.findByRole('table', { name: 'Relatório de jornadas por funcionário' })

    await userEvent.click(screen.getByRole('combobox', { name: 'Escala' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Rascunho (em edição)' }))
    await waitFor(() =>
      expect(listReportEntries).toHaveBeenLastCalledWith('draft', '2026-11-01', '2026-11-15'),
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Exportar CSV' }))
    expect(downloadCsv).toHaveBeenCalledTimes(1)
    const [fileName, content] = downloadCsv.mock.calls[0] as [string, string]
    expect(fileName).toBe('relatorio-escalas_2026-11-02_a_2026-11-15_rascunho.csv')
    expect(content.startsWith('﻿Funcionário;Setor;Dias trabalhados;Horas planejadas')).toBe(true)
    expect(content).toContain('Ana Lima;Bar;2;16;88;-72;4;1;1;0;0;0;0;0;')
    expect(content).toContain('TOTAL;;')
  })
})
