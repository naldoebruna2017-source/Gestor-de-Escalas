import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '../test-utils'

const updateAbsence = vi.fn()
const base = {
  reason: null,
  document_path: null,
  requested_by: null,
  reviewed_by: null,
  reviewed_at: null,
  created_at: '',
  updated_at: '',
}
vi.mock('@/services/absences.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/absences.service')>()),
  listAbsences: vi.fn().mockResolvedValue([
    {
      ...base,
      id: 'a1',
      employee_id: 'e1',
      absence_type: 'vacation',
      start_date: '2027-02-01',
      end_date: '2027-02-10',
      status: 'pending',
      employee: {
        id: 'e1',
        full_name: 'Ana Lima',
        display_name: null,
        color: null,
        deleted_at: null,
        department_id: null,
      },
    },
    {
      ...base,
      id: 'a2',
      employee_id: 'e2',
      absence_type: 'medical_leave',
      start_date: '2027-01-05',
      end_date: '2027-01-05',
      status: 'approved',
      document_path: 'e2/a2/atestado.pdf',
      employee: {
        id: 'e2',
        full_name: 'Bruno Reis',
        display_name: null,
        color: null,
        deleted_at: null,
        department_id: null,
      },
    },
  ]),
  setAbsenceStatus: (...args: unknown[]) => updateAbsence(...args),
}))

const { default: AbsencesPage } = await import('@/features/absences/AbsencesPage')

describe('AbsencesPage', () => {
  it('lista ausências com período em dias, situação e comprovante', async () => {
    renderWithProviders(<AbsencesPage />)
    const table = await screen.findByRole('table', { name: 'Ausências' })
    expect(within(table).getByText('01/02/2027 a 10/02/2027')).toBeInTheDocument()
    expect(within(table).getByText(/10 dia\(s\)/)).toBeInTheDocument()
    expect(within(table).getAllByRole('button', { name: /Abrir/ })).toHaveLength(1)
    expect(screen.getByText('1 pendente(s) de aprovação no período.')).toBeInTheDocument()
  })

  it('filtra pendentes e aprova pelo menu de ações', async () => {
    updateAbsence.mockResolvedValue(undefined)
    renderWithProviders(<AbsencesPage />)
    await screen.findByRole('table', { name: 'Ausências' })

    await userEvent.click(screen.getByRole('tab', { name: /Pendentes/ }))
    const table = screen.getByRole('table', { name: 'Ausências' })
    expect(within(table).queryByText('Bruno Reis')).not.toBeInTheDocument()

    await userEvent.click(within(table).getByRole('button', { name: 'Ações para Ana Lima' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Aprovar' }))
    await waitFor(() => expect(updateAbsence).toHaveBeenCalledWith('a1', 'approved'))
  })
})
