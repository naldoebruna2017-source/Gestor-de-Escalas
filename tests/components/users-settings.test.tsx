import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { buildAuth, renderWithProviders } from '../test-utils'

const baseProfile = {
  is_active: true,
  must_change_password: false,
  created_at: '2026-12-01T12:00:00Z',
  updated_at: '2026-12-01T12:00:00Z',
}

vi.mock('@/services/users.service', () => ({
  listUsers: vi.fn().mockResolvedValue([
    {
      ...baseProfile,
      id: 'user-1',
      email: 'admin@bar.com',
      full_name: 'Admin Atual',
      role: 'admin',
      employees: [],
    },
    {
      ...baseProfile,
      id: 'user-2',
      email: 'func@bar.com',
      full_name: 'Funcionária',
      role: 'employee',
      must_change_password: true,
      employees: [{ id: 'e1', full_name: 'Funcionária Cadastro', deleted_at: null }],
    },
  ]),
}))
vi.mock('@/services/employees.service', () => ({ listEmployees: vi.fn().mockResolvedValue([]) }))

const { UsersSettings } = await import('@/features/users/UsersSettings')

describe('UsersSettings', () => {
  it('lista usuários com papel, vínculo e pendências', async () => {
    renderWithProviders(<UsersSettings />, { auth: buildAuth({ role: 'admin' }) })
    expect(await screen.findAllByText('Funcionária Cadastro')).not.toHaveLength(0)
    expect(screen.getAllByText('Troca de senha pendente').length).toBeGreaterThan(0)
  })

  it('não oferece ações sobre a própria conta (evita auto-bloqueio)', async () => {
    const auth = buildAuth({
      role: 'admin',
      user: { id: 'user-1', email: 'admin@bar.com' } as never,
    })
    renderWithProviders(<UsersSettings />, { auth })
    await screen.findAllByText('Funcionária Cadastro')
    const table = screen.getByRole('table')
    const selfRow = within(table).getByText('Admin Atual').closest('tr') as HTMLElement
    const otherRow = within(table).getByText('Funcionária').closest('tr') as HTMLElement
    expect(within(selfRow).queryByRole('button', { name: /Ações/ })).not.toBeInTheDocument()
    expect(
      within(otherRow).getByRole('button', { name: /Ações para Funcionária/ }),
    ).toBeInTheDocument()
  })
})
