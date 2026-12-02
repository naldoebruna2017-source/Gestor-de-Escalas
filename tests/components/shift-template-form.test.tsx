import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '../test-utils'

vi.mock('@/services/departments.service', () => ({
  listDepartments: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/services/business-settings.service', () => ({
  fetchBusinessSettings: vi.fn().mockResolvedValue({
    night_period_start: '22:00:00',
    night_period_end: '05:00:00',
  }),
}))
vi.mock('@/services/shift-templates.service', () => ({
  createShiftTemplate: vi.fn(),
  updateShiftTemplate: vi.fn(),
}))

const { ShiftTemplateFormDialog } = await import('@/features/shifts/ShiftTemplateFormDialog')

describe('ShiftTemplateFormDialog', () => {
  it('calcula a prévia do turno noturno em tempo real', async () => {
    renderWithProviders(<ShiftTemplateFormDialog open onOpenChange={vi.fn()} />)
    await userEvent.type(screen.getByLabelText('Início'), '1800')
    await userEvent.type(screen.getByLabelText('Término'), '0200')

    const preview = screen.getByText('Duração').closest('[aria-live]') as HTMLElement
    expect(within(preview).getByText('8h')).toBeInTheDocument()
    expect(within(preview).getByText('7h')).toBeInTheDocument()
    expect(await within(preview).findByText('4h')).toBeInTheDocument()
    expect(within(preview).getByText(/Atravessa/)).toBeInTheDocument()
  })
})
