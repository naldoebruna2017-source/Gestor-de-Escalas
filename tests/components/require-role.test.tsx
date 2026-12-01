import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { RequireRole } from '@/features/auth/RequireRole'

import { buildAuth, renderWithProviders } from '../test-utils'

describe('RequireRole', () => {
  it('renderiza o conteúdo quando o papel é suficiente', () => {
    renderWithProviders(<RequireRole minRole="manager">conteúdo restrito</RequireRole>, {
      auth: buildAuth({ role: 'admin' }),
    })
    expect(screen.getByText('conteúdo restrito')).toBeInTheDocument()
  })

  it('bloqueia quando o papel é insuficiente', () => {
    renderWithProviders(<RequireRole minRole="manager">conteúdo restrito</RequireRole>, {
      auth: buildAuth({ role: 'employee' }),
    })
    expect(screen.queryByText('conteúdo restrito')).not.toBeInTheDocument()
    expect(screen.getByText('Acesso restrito')).toBeInTheDocument()
  })
})
