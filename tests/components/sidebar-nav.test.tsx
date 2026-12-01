import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { SidebarNav } from '@/layouts/SidebarNav'

import { buildAuth, renderWithProviders } from '../test-utils'

const STAFF_ITEMS = [
  'Dashboard',
  'Escalas',
  'Funcionários',
  'Turnos',
  'Folgas e ausências',
  'Relatórios',
  'Configurações',
]

describe('SidebarNav', () => {
  it('exibe os 7 módulos de gestão, na ordem definida, para gerente', () => {
    renderWithProviders(<SidebarNav />, { auth: buildAuth({ role: 'manager' }) })
    const links = screen.getAllByRole('link').map((link) => link.textContent)
    expect(links).toEqual(STAFF_ITEMS)
  })

  it('exibe apenas "Minha escala" para funcionário', () => {
    renderWithProviders(<SidebarNav />, { auth: buildAuth({ role: 'employee' }) })
    const links = screen.getAllByRole('link').map((link) => link.textContent)
    expect(links).toEqual(['Minha escala'])
  })

  it('não exibe itens sem papel ativo', () => {
    renderWithProviders(<SidebarNav />, { auth: buildAuth({ role: null }) })
    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })

  it('marca o item ativo pela rota', () => {
    renderWithProviders(<SidebarNav />, { auth: buildAuth({ role: 'admin' }), route: '/turnos' })
    expect(screen.getByRole('link', { name: 'Turnos' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current')
  })
})
