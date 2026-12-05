import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { buildAuth, renderWithProviders } from '../test-utils'
import {
  employeeFixture,
  entryFixture,
  periodFixture,
  settingsFixture,
  templateFixture,
} from './schedule-fixtures'

const findPeriodContaining = vi.fn()
const listEntriesInRange = vi.fn()
const createPeriod = vi.fn()
const publishPeriod = vi.fn()

vi.mock('@/services/schedules.service', () => ({
  findPeriodContaining: (...args: unknown[]) => findPeriodContaining(...args),
  listEntriesInRange: (...args: unknown[]) => listEntriesInRange(...args),
  createPeriod: (...args: unknown[]) => createPeriod(...args),
  publishPeriod: (...args: unknown[]) => publishPeriod(...args),
}))
const listApprovedAbsences = vi.fn()
vi.mock('@/services/absences.service', () => ({
  listApprovedAbsences: (...args: unknown[]) => listApprovedAbsences(...args),
}))
vi.mock('@/services/business-settings.service', () => ({
  fetchBusinessSettings: vi.fn().mockResolvedValue(settingsFixture),
}))
vi.mock('@/services/shift-templates.service', () => ({
  listShiftTemplates: vi.fn().mockResolvedValue([templateFixture]),
}))
vi.mock('@/services/employees.service', () => ({
  listEmployees: vi.fn().mockResolvedValue([
    employeeFixture('e1', 'Ana Lima', {
      profile_id: 'u1',
      profile: {
        id: 'u1',
        email: 'ana@bar.com',
        full_name: 'Ana Lima',
        role: 'employee',
        is_active: true,
      },
    }),
    employeeFixture('e2', 'Bruno Reis', { contract_weekly_minutes: 1200, display_name: 'Noite' }),
  ]),
}))

const { default: SchedulesPage } = await import('@/features/schedules/SchedulesPage')

function renderPage(route = '/escalas?semana=2026-12-09') {
  return renderWithProviders(
    <Routes>
      <Route path="/escalas" element={<SchedulesPage />} />
    </Routes>,
    { auth: buildAuth({ role: 'manager' }), route },
  )
}

describe('SchedulesPage', () => {
  beforeEach(() => {
    listApprovedAbsences.mockImplementation(async () => [])
    findPeriodContaining.mockImplementation(async () => null)
    listEntriesInRange.mockImplementation(async () => [])
  })

  it('alinha a semana ao início configurado e cria a escala', async () => {
    createPeriod.mockImplementation(async () => periodFixture())
    renderPage()

    expect(await screen.findByText('Semana de 07/12/2026 – 13/12/2026')).toBeInTheDocument()
    expect(findPeriodContaining).toHaveBeenCalledWith('2026-12-07')
    await userEvent.click(await screen.findByRole('button', { name: /Criar em branco/ }))
    await waitFor(() => expect(createPeriod).toHaveBeenCalledWith('2026-12-07', '2026-12-13'))
  })

  it('monta a grade, calcula totais e alerta descanso insuficiente', async () => {
    findPeriodContaining.mockImplementation(async (date: string) =>
      date === '2026-12-07' ? periodFixture() : null,
    )
    listEntriesInRange.mockImplementation(async () => [
      entryFixture({ id: 'a', employee_id: 'e1', work_date: '2026-12-07' }), // 18:00–02:00
      entryFixture({
        id: 'b',
        employee_id: 'e1',
        work_date: '2026-12-08',
        start_time: '10:00:00',
        end_time: '17:00:00',
        is_overnight: false,
        break_minutes: 30,
      }),
      entryFixture({
        id: 'c',
        employee_id: 'e2',
        work_date: '2026-12-09',
        entry_type: 'day_off',
        start_time: null,
        end_time: null,
        break_minutes: 0,
        is_overnight: null,
      }),
    ])
    renderPage()

    const table = await screen.findByRole('table', { name: /Escala semanal/ })
    const anaRow = within(table)
      .getByRole('rowheader', { name: 'Ana Lima' })
      .closest('tr') as HTMLElement
    expect(
      within(anaRow).getByRole('button', {
        name: /Editar lançamento de Ana Lima: Trabalho, 18:00–02:00/,
      }),
    ).toBeInTheDocument()
    // O nome completo é sempre exibido; o apelido ("Noite") aparece como complemento.
    const brunoRow = within(table)
      .getByRole('rowheader', { name: /Bruno Reis/ })
      .closest('tr') as HTMLElement
    expect(within(brunoRow).getByText('Noite')).toBeInTheDocument()
    // 7h (18:00–02:00 − 1h) + 6h30 (10:00–17:00 − 30min)
    expect(within(anaRow).getByText('13h30')).toBeInTheDocument()

    expect(screen.getByRole('region', { name: 'Alertas da CLT' })).toHaveTextContent(
      '2 alerta(s) da CLT',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Ver detalhes' }))
    expect(
      screen.getByText(/Descanso de 8h entre as jornadas de 07\/12\/2026 e 08\/12\/2026/),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Intervalo de 30min em 08\/12\/2026; o mínimo para esta jornada é 1h/),
    ).toBeInTheDocument()

    expect(
      within(table).getByRole('button', { name: /Editar lançamento de Bruno Reis: Folga/ }),
    ).toBeInTheDocument()
  })

  it('abre a escala individual da semana ao clicar no nome, sem permitir edição', async () => {
    findPeriodContaining.mockImplementation(async (date: string) =>
      date === '2026-12-07' ? periodFixture() : null,
    )
    listEntriesInRange.mockImplementation(async () => [
      entryFixture({ id: 'a', employee_id: 'e1', work_date: '2026-12-07', notes: 'Abertura' }),
      entryFixture({
        id: 'b',
        employee_id: 'e1',
        work_date: '2026-12-08',
        start_time: '10:00:00',
        end_time: '17:00:00',
        is_overnight: false,
        break_minutes: 30,
      }),
      entryFixture({
        id: 'c',
        employee_id: 'e1',
        work_date: '2026-12-09',
        entry_type: 'bonus_day_off',
        start_time: null,
        end_time: null,
        break_minutes: 0,
        is_overnight: null,
      }),
      entryFixture({ id: 'd', employee_id: 'e2', work_date: '2026-12-07' }),
    ])
    const user = userEvent.setup()
    renderPage()

    const table = await screen.findByRole('table', { name: /Escala semanal/ })
    const cellsBefore = within(table).getAllByRole('cell').length
    await user.click(
      within(within(table).getByRole('rowheader', { name: 'Ana Lima' })).getByRole('button', {
        name: 'Ana Lima',
      }),
    )

    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('heading', { name: 'Ana Lima' })).toBeInTheDocument()
    expect(within(sheet).getByText(/Semana de 07\/12\/2026 – 13\/12\/2026/)).toBeInTheDocument()
    expect(within(sheet).getByText(/Rascunho/)).toBeInTheDocument()
    // 7h (18:00–02:00 − 1h) + 6h30 (10:00–17:00 − 30min); 2 dias de trabalho; 1 Day Off.
    const totals = within(sheet).getByLabelText('Totais da semana')
    expect(totals).toHaveTextContent('13h30')
    expect(totals).toHaveTextContent('Dias de trabalho2')
    expect(totals).toHaveTextContent('Folgas/ausências1')
    const days = within(sheet).getByRole('list', { name: 'Dias da semana' })
    expect(within(days).getAllByRole('listitem')).toHaveLength(7)
    expect(within(days).getByText('18:00–02:00')).toBeInTheDocument()
    expect(within(days).getByText('Obs.: Abertura')).toBeInTheDocument()
    expect(within(days).getByText('Day Off')).toBeInTheDocument()
    expect(within(days).getAllByText('Sem lançamento')).toHaveLength(4)
    expect(within(days).getByText(/Descanso de 8h entre as jornadas/)).toBeInTheDocument()
    // Somente leitura: nenhum botão de edição dentro da visualização individual.
    expect(
      within(sheet).queryByRole('button', { name: /Editar|Adicionar/ }),
    ).not.toBeInTheDocument()
    // Outros funcionários não aparecem.
    expect(within(sheet).queryByText('Bruno Reis')).not.toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(within(table).getAllByRole('cell')).toHaveLength(cellsBefore)
  })

  it('publica com resumo de alertas e funcionários notificados', async () => {
    findPeriodContaining.mockImplementation(async (date: string) =>
      date === '2026-12-07' ? periodFixture() : null,
    )
    listEntriesInRange.mockImplementation(async () => [
      entryFixture({ id: 'a', employee_id: 'e1', work_date: '2026-12-07' }),
    ])
    publishPeriod.mockImplementation(async () => ({ version: 1, entries: 1, notified: 1 }))
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Publicar' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Serão notificados').nextElementSibling).toHaveTextContent('1')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publicar versão 1' }))
    await waitFor(() => expect(publishPeriod).toHaveBeenCalledWith('p1'))
  })

  it('bloqueia edição em período arquivado', async () => {
    findPeriodContaining.mockImplementation(async (date: string) =>
      date === '2026-12-07'
        ? periodFixture({
            status: 'archived',
            published_version: 2,
            published_at: '2026-12-01T12:00:00Z',
            has_unpublished_changes: false,
          })
        : null,
    )
    listEntriesInRange.mockImplementation(async () => [
      entryFixture({ id: 'a', employee_id: 'e1', work_date: '2026-12-07' }),
    ])
    renderPage()

    const table = await screen.findByRole('table', { name: /Escala semanal/ })
    expect(
      within(table).queryByRole('button', { name: /Adicionar lançamento/ }),
    ).not.toBeInTheDocument()
    expect(
      within(table).getByRole('button', { name: /Editar lançamento de Ana Lima/ }),
    ).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Publicar/ })).not.toBeInTheDocument()
  })

  it('mostra ausência aprovada na grade e alerta trabalho lançado durante ela', async () => {
    findPeriodContaining.mockImplementation(async (date: string) =>
      date === '2026-12-07' ? periodFixture() : null,
    )
    listEntriesInRange.mockImplementation(async () => [
      entryFixture({
        id: 'a',
        employee_id: 'e2',
        work_date: '2026-12-10',
        start_time: '10:00:00',
        end_time: '14:00:00',
        break_minutes: 0,
        is_overnight: false,
      }),
    ])
    listApprovedAbsences.mockImplementation(async () => [
      {
        id: 'v',
        employee_id: 'e2',
        absence_type: 'vacation',
        start_date: '2026-12-09',
        end_date: '2026-12-20',
        status: 'approved',
      },
    ])
    renderPage()

    const table = await screen.findByRole('table', { name: /Escala semanal/ })
    const brunoRow = within(table)
      .getByRole('rowheader', { name: 'Bruno Reis' })
      .closest('tr') as HTMLElement
    expect(
      await within(brunoRow).findAllByRole('img', { name: 'Ausência aprovada: Férias' }),
    ).toHaveLength(5)
    expect(listApprovedAbsences).toHaveBeenCalledWith('2026-12-07', '2026-12-13')
    expect(
      screen.queryByRole('img', { name: 'Ausência aprovada: Atestado' }),
    ).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ver detalhes' }))
    expect(
      screen.getByText(
        /Trabalho lançado em 10\/12\/2026 durante ausência aprovada \(Férias, 09\/12\/2026 a 20\/12\/2026\)/,
      ),
    ).toBeInTheDocument()
  })
})
