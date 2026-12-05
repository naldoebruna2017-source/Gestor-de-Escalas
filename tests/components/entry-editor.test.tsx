import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '../test-utils'
import { employeeFixture, entryFixture, periodFixture, templateFixture } from './schedule-fixtures'

const createEntries = vi.fn()
const updateEntry = vi.fn()
const deleteEntry = vi.fn()
vi.mock('@/services/schedules.service', () => ({
  createEntries: (...args: unknown[]) => createEntries(...args),
  updateEntry: (...args: unknown[]) => updateEntry(...args),
  deleteEntry: (...args: unknown[]) => deleteEntry(...args),
}))

const { EntryEditorDialog } = await import('@/features/schedules/EntryEditorDialog')

const DATES = [
  '2026-12-07',
  '2026-12-08',
  '2026-12-09',
  '2026-12-10',
  '2026-12-11',
  '2026-12-12',
  '2026-12-13',
]
const employee = employeeFixture('e1', 'Ana Lima')

function renderEditor(
  target: Parameters<typeof EntryEditorDialog>[0]['target'],
  onClose = vi.fn(),
) {
  renderWithProviders(
    <EntryEditorDialog
      target={target}
      period={periodFixture()}
      dates={DATES}
      templates={[templateFixture]}
      onClose={onClose}
    />,
  )
  return onClose
}

describe('EntryEditorDialog', () => {
  it('aplica modelo de turno e repete o lançamento em outros dias numa única gravação', async () => {
    createEntries.mockResolvedValue(undefined)
    const callsBefore = createEntries.mock.calls.length
    const onClose = renderEditor({ employee, date: '2026-12-07' })

    await userEvent.click(screen.getByRole('combobox', { name: 'Modelo de turno' }))
    await userEvent.click(await screen.findByRole('option', { name: /Noite/ }))
    expect(screen.getByLabelText('Início')).toHaveValue('18:00')
    expect(screen.getByLabelText('Término')).toHaveValue('02:00')
    expect(screen.getByText('Termina no dia seguinte')).toBeInTheDocument()

    const repeat = screen.getByRole('group', { name: 'Repetir em outros dias' })
    await userEvent.click(within(repeat).getByRole('button', { name: /ter 08\/12/ }))
    await userEvent.click(within(repeat).getByRole('button', { name: /qua 09\/12/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar em 3 dias' }))

    await waitFor(() => expect(createEntries.mock.calls.length).toBe(callsBefore + 1))
    const rows = createEntries.mock.calls.at(-1)?.[0] as Array<Record<string, unknown>>
    expect(rows.map((row) => row.work_date)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09'])
    expect(rows[0]).toMatchObject({
      period_id: 'p1',
      employee_id: 'e1',
      entry_type: 'work',
      shift_template_id: 't1',
      start_time: '18:00',
      end_time: '02:00',
      break_minutes: 60,
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('folga não envia horários e valida horários do trabalho', async () => {
    createEntries.mockResolvedValue(undefined)
    renderEditor({ employee, date: '2026-12-07' })

    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(await screen.findAllByText('Horário inválido. Use HH:MM (24h).')).toHaveLength(2)

    await userEvent.click(screen.getByRole('radio', { name: 'Folga' }))
    expect(screen.queryByLabelText('Início')).not.toBeInTheDocument()
    const callsBefore = createEntries.mock.calls.length
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    await waitFor(() => expect(createEntries.mock.calls.length).toBe(callsBefore + 1))
    expect(createEntries.mock.calls.at(-1)?.[0]).toEqual([
      expect.objectContaining({
        entry_type: 'day_off',
        start_time: null,
        end_time: null,
        break_minutes: 0,
        shift_template_id: null,
        is_special: false,
      }),
    ])
  })

  it('lança Day Off sem horários', async () => {
    createEntries.mockResolvedValue(undefined)
    renderEditor({ employee, date: '2026-12-07' })

    await userEvent.click(screen.getByRole('radio', { name: 'Day Off' }))
    expect(screen.queryByLabelText('Início')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    await waitFor(() => expect(createEntries).toHaveBeenCalled())
    expect(createEntries.mock.calls.at(-1)?.[0]).toEqual([
      expect.objectContaining({ entry_type: 'bonus_day_off', start_time: null, end_time: null }),
    ])
  })

  it('lança em massa para outros funcionários a partir do novo lançamento', async () => {
    createEntries.mockResolvedValue(undefined)
    const others = [
      employee,
      employeeFixture('e2', 'Bruno Reis'),
      employeeFixture('e3', 'Carla Dias', { termination_date: '2026-12-07' }),
    ]
    const onClose = vi.fn()
    renderWithProviders(
      <EntryEditorDialog
        target={{ employee, date: '2026-12-07' }}
        period={periodFixture()}
        dates={DATES}
        templates={[templateFixture]}
        employees={others}
        onClose={onClose}
      />,
    )

    // Fica logo abaixo do modelo de turno.
    const template = screen.getByRole('combobox', { name: 'Modelo de turno' })
    const toggleBulk = screen.getByRole('button', { name: 'Lançar em massa' })
    expect(
      template.compareDocumentPosition(toggleBulk) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: /Bruno Reis/ })).not.toBeInTheDocument()

    await userEvent.click(toggleBulk)
    // O próprio funcionário não aparece na lista de "outros".
    expect(screen.queryByRole('checkbox', { name: /Ana Lima/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: /Bruno Reis/ }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Carla Dias/ }))

    await userEvent.type(screen.getByLabelText('Início'), '2120')
    await userEvent.type(screen.getByLabelText('Término'), '0620')
    const repeat = screen.getByRole('group', { name: 'Repetir em outros dias' })
    await userEvent.click(within(repeat).getByRole('button', { name: /ter 08\/12/ }))

    await userEvent.click(screen.getByRole('button', { name: 'Adicionar 6 lançamentos' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    const rows = createEntries.mock.calls.at(-1)?.[0] as Array<Record<string, unknown>>
    // Carla foi desligada em 07/12: o dia 08/12 fica de fora.
    expect(rows.map((row) => `${String(row.employee_id)} ${String(row.work_date)}`)).toEqual([
      'e1 2026-12-07',
      'e1 2026-12-08',
      'e2 2026-12-07',
      'e2 2026-12-08',
      'e3 2026-12-07',
    ])
    expect(rows[2]).toMatchObject({
      period_id: periodFixture().id,
      entry_type: 'work',
      start_time: '21:20',
      end_time: '06:20',
    })
  })

  it('não oferece lançamento em massa ao editar um lançamento existente', async () => {
    renderWithProviders(
      <EntryEditorDialog
        target={{
          employee,
          date: '2026-12-07',
          entry: entryFixture({ id: 'x', employee_id: 'e1', work_date: '2026-12-07' }),
        }}
        period={periodFixture()}
        dates={DATES}
        templates={[templateFixture]}
        employees={[employee, employeeFixture('e2', 'Bruno Reis')]}
        onClose={vi.fn()}
      />,
    )
    expect(await screen.findByText('Editar lançamento')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lançar em massa' })).not.toBeInTheDocument()
  })

  it('mostra conflito de horário retornado pelo banco', async () => {
    createEntries.mockImplementation(() =>
      Promise.reject({
        code: '23P01',
        message:
          'conflicting key value violates exclusion constraint "schedule_entries_no_overlap"',
      }),
    )
    renderEditor({ employee, date: '2026-12-07' })
    await userEvent.type(screen.getByLabelText('Início'), '1800')
    await userEvent.type(screen.getByLabelText('Término'), '0200')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(
      await screen.findByText('O funcionário já possui um turno neste horário.'),
    ).toBeInTheDocument()
  })

  it('edita e remove lançamentos existentes', async () => {
    updateEntry.mockResolvedValue(undefined)
    deleteEntry.mockResolvedValue(undefined)
    const entry = entryFixture({
      id: 'x1',
      employee_id: 'e1',
      work_date: '2026-12-07',
      notes: 'Evento',
    })
    const onClose = renderEditor({ employee, date: '2026-12-07', entry })

    expect(screen.getByLabelText('Início')).toHaveValue('18:00')
    expect(screen.queryByRole('group', { name: 'Repetir em outros dias' })).not.toBeInTheDocument()

    const end = screen.getByLabelText('Término')
    await userEvent.clear(end)
    await userEvent.type(end, '0300')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(updateEntry).toHaveBeenCalledWith(
        'x1',
        expect.objectContaining({ end_time: '03:00', notes: 'Evento' }),
      ),
    )
    expect(onClose).toHaveBeenCalled()
  })
})
