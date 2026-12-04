import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { buildAuth, renderWithProviders } from '../test-utils'
import { periodFixture, settingsFixture } from './schedule-fixtures'

const getMyEmployee = vi.fn()
const listMyPublishedEntries = vi.fn()
const findPeriodContaining = vi.fn()
vi.mock('@/services/my-schedule.service', () => ({
  getMyEmployee: (...args: unknown[]) => getMyEmployee(...args),
  listMyPublishedEntries: (...args: unknown[]) => listMyPublishedEntries(...args),
  listMyAbsences: vi.fn().mockResolvedValue([
    {
      id: 'ab',
      absence_type: 'vacation',
      start_date: '2027-01-04',
      end_date: '2027-01-18',
      status: 'approved',
    },
  ]),
}))
vi.mock('@/services/schedules.service', () => ({
  findPeriodContaining: (...args: unknown[]) => findPeriodContaining(...args),
}))
vi.mock('@/services/business-settings.service', () => ({
  fetchBusinessSettings: vi.fn().mockResolvedValue(settingsFixture),
}))

const { default: MySchedulePage } = await import('@/features/my-schedule/MySchedulePage')

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/minha-escala" element={<MySchedulePage />} />
    </Routes>,
    {
      auth: buildAuth({ role: 'employee', user: { id: 'u1' } as never }),
      route: '/minha-escala?semana=2026-12-09',
    },
  )
}

const employee = {
  id: 'e1',
  full_name: 'Ana Lima',
  display_name: null,
  contract_weekly_minutes: 2640,
  department: null,
  position: null,
}

describe('MySchedulePage', () => {
  beforeEach(() => {
    getMyEmployee.mockImplementation(async () => employee)
    listMyPublishedEntries.mockImplementation(async () => [])
    findPeriodContaining.mockImplementation(async () => null)
  })

  it('informa quando o login não está vinculado a um funcionário', async () => {
    getMyEmployee.mockImplementation(async () => null)
    renderPage()
    expect(await screen.findByText('Acesso não vinculado a um funcionário')).toBeInTheDocument()
  })

  it('informa quando a escala da semana não foi publicada', async () => {
    renderPage()
    expect(await screen.findByText('Escala ainda não publicada')).toBeInTheDocument()
    expect(screen.getByText('Semana de 07/12/2026 – 13/12/2026')).toBeInTheDocument()
    expect(screen.getByText('Férias')).toBeInTheDocument()
  })

  it('mostra a escala publicada com totais da semana', async () => {
    findPeriodContaining.mockImplementation(async () =>
      periodFixture({
        status: 'published',
        published_version: 2,
        published_at: '2026-12-05T15:00:00Z',
        has_unpublished_changes: false,
      }),
    )
    listMyPublishedEntries.mockImplementation(async () => [
      {
        id: 'p1',
        employee_id: 'e1',
        work_date: '2026-12-07',
        entry_type: 'work',
        start_time: '18:00:00',
        end_time: '02:00:00',
        break_minutes: 60,
        is_overnight: true,
        is_special: false,
        notes: 'Evento',
        shift_template: { name: 'Noite', code: 'N' },
      },
      {
        id: 'p2',
        employee_id: 'e1',
        work_date: '2026-12-08',
        entry_type: 'day_off',
        start_time: null,
        end_time: null,
        break_minutes: 0,
        is_overnight: null,
        is_special: false,
        notes: null,
        shift_template: null,
      },
    ])
    renderPage()

    expect(await screen.findByText('Publicada · v2')).toBeInTheDocument()
    expect(screen.getByText('18:00 – 02:00 (+1)')).toBeInTheDocument()
    expect(screen.getByText('Noite · intervalo de 1h')).toBeInTheDocument()
    expect(screen.getByText('Evento')).toBeInTheDocument()
    expect(screen.getByText('Folga')).toBeInTheDocument()
    expect(screen.getByText('7h')).toBeInTheDocument()
    expect(listMyPublishedEntries).toHaveBeenCalledWith('e1', '2026-12-07', '2026-12-13')
  })
})
