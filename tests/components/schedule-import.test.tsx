import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '@/lib/errors'

import { renderWithProviders } from '../test-utils'
import { employeeFixture, settingsFixture, templateFixture } from './schedule-fixtures'

const importScheduleEntries = vi.fn()
const downloadSheetFromLink = vi.fn()
vi.mock('@/services/schedule-import.service', () => ({
  importScheduleEntries: (...args: unknown[]) => importScheduleEntries(...args),
  downloadSheetFromLink: (...args: unknown[]) => downloadSheetFromLink(...args),
}))
const listReportEntries = vi.fn()
vi.mock('@/services/reports.service', () => ({
  listReportEntries: (...args: unknown[]) => listReportEntries(...args),
}))
vi.mock('@/services/business-settings.service', () => ({
  fetchBusinessSettings: vi.fn().mockResolvedValue(settingsFixture),
}))
vi.mock('@/services/shift-templates.service', () => ({
  listShiftTemplates: vi.fn().mockResolvedValue([templateFixture]),
}))
vi.mock('@/services/employees.service', () => ({
  listEmployees: vi
    .fn()
    .mockResolvedValue([employeeFixture('e1', 'Ana Lima'), employeeFixture('e2', 'Bruno Reis')]),
}))

const { ImportScheduleDialog } = await import('@/features/schedule-import/ImportScheduleDialog')

const CSV = [
  'Funcionário;Data;Tipo;Entrada;Saída;Intervalo',
  'Ana Lima;01/02/2027;;18:00;02:00;60',
  'Fulano;02/02/2027;Folga;;;',
].join('\n')

function renderDialog() {
  const onGoToDate = vi.fn()
  const onOpenChange = vi.fn()
  renderWithProviders(
    <ImportScheduleDialog open onOpenChange={onOpenChange} onGoToDate={onGoToDate} />,
  )
  return { onGoToDate, onOpenChange }
}

describe('ImportScheduleDialog', () => {
  beforeEach(() => {
    listReportEntries.mockImplementation(async () => [])
  })

  it('importa um arquivo após associar o funcionário desconhecido', async () => {
    importScheduleEntries.mockResolvedValue({
      inserted: 2,
      removed: 0,
      skipped: 0,
      periodsCreated: 1,
      periodIds: ['p9'],
    })
    const user = userEvent.setup()
    const { onGoToDate } = renderDialog()

    await user.upload(
      screen.getByLabelText('Arquivo da planilha'),
      new File([CSV], 'escala.csv', { type: 'text/csv' }),
    )

    expect(await screen.findByText('Funcionários da planilha (2)')).toBeInTheDocument()
    expect(screen.getByText('Lista (modelo do sistema)')).toBeInTheDocument()
    expect(listReportEntries).toHaveBeenCalledWith('draft', '2027-01-31', '2027-02-03')
    expect(await screen.findByText(/Funcionário não identificado/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Importar 1 lançamento/ })).toBeDisabled()

    await user.click(screen.getByRole('combobox', { name: 'Funcionário para Fulano' }))
    await user.click(await screen.findByRole('option', { name: 'Bruno Reis' }))

    const submit = await screen.findByRole('button', { name: /Importar 2 lançamento/ })
    expect(submit).toBeEnabled()
    await user.click(submit)

    await waitFor(() => expect(importScheduleEntries).toHaveBeenCalledTimes(1))
    const [rows, mode] = importScheduleEntries.mock.calls[0] as [unknown[], string]
    expect(mode).toBe('replace')
    expect(rows).toEqual([
      expect.objectContaining({
        row: 'Linha 2',
        employee_id: 'e1',
        work_date: '2027-02-01',
        entry_type: 'work',
        start_time: '18:00',
        end_time: '02:00',
        break_minutes: 60,
      }),
      expect.objectContaining({
        row: 'Linha 3',
        employee_id: 'e2',
        work_date: '2027-02-02',
        entry_type: 'day_off',
      }),
    ])

    expect(await screen.findByText('2 lançamento(s) importado(s)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ver a semana importada' }))
    expect(onGoToDate).toHaveBeenCalledWith('2027-02-01')
  })

  it('permite importar ignorando as linhas com erro', async () => {
    importScheduleEntries.mockResolvedValue({
      inserted: 1,
      removed: 0,
      skipped: 0,
      periodsCreated: 0,
      periodIds: [],
    })
    const user = userEvent.setup()
    renderDialog()
    await user.upload(
      screen.getByLabelText('Arquivo da planilha'),
      new File([CSV], 'escala.csv', { type: 'text/csv' }),
    )
    await user.click(await screen.findByLabelText(/Importar sem as 1 linha/))
    await user.click(screen.getByRole('button', { name: /Importar 1 lançamento/ }))
    await waitFor(() => expect(importScheduleEntries).toHaveBeenCalled())
    const lastCall = importScheduleEntries.mock.calls.at(-1) as [unknown[], string]
    expect(lastCall[0]).toHaveLength(1)
  })

  it('mostra o erro do banco sem fechar a pré-visualização', async () => {
    importScheduleEntries.mockRejectedValue(
      new AppError('Linha 2 (01/02/2027): turno sobreposto a outro lançamento do funcionário'),
    )
    const user = userEvent.setup()
    renderDialog()
    await user.upload(
      screen.getByLabelText('Arquivo da planilha'),
      new File([CSV.split('\n').slice(0, 2).join('\n')], 'escala.csv'),
    )
    await user.click(await screen.findByRole('button', { name: /Importar 1 lançamento/ }))
    expect(await screen.findByText(/turno sobreposto/)).toBeInTheDocument()
    expect(screen.getByText('Funcionários da planilha (1)')).toBeInTheDocument()
  })

  it('carrega pelo link do Google Sheets e informa planilha não compartilhada', async () => {
    const user = userEvent.setup()
    renderDialog()
    await user.click(screen.getByRole('tab', { name: /Link do Google Sheets/ }))

    downloadSheetFromLink.mockRejectedValueOnce(
      new AppError('A planilha não está acessível.', 'not_shared'),
    )
    const input = screen.getByLabelText('Link da planilha')
    await user.type(input, 'https://docs.google.com/spreadsheets/d/abc/edit')
    await user.click(screen.getByRole('button', { name: /Carregar/ }))
    expect(await screen.findByText('A planilha não está acessível.')).toBeInTheDocument()

    downloadSheetFromLink.mockResolvedValueOnce(new TextEncoder().encode(CSV).buffer)
    await user.click(screen.getByRole('button', { name: /Carregar/ }))
    expect(await screen.findByText('Funcionários da planilha (2)')).toBeInTheDocument()
    expect(downloadSheetFromLink).toHaveBeenLastCalledWith(
      'https://docs.google.com/spreadsheets/d/abc/edit',
    )
  })
})
