import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '../test-utils'

const createEmployee = vi.fn()
vi.mock('@/services/employees.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/employees.service')>()),
  createEmployee: (...args: unknown[]) => createEmployee(...args),
  updateEmployee: vi.fn(),
}))
vi.mock('@/services/departments.service', () => ({
  listDepartments: vi.fn().mockResolvedValue([{ id: 'd1', name: 'Cozinha', deleted_at: null }]),
  listPositions: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/services/users.service', () => ({ listUsers: vi.fn().mockResolvedValue([]) }))

const { EmployeeFormDialog } = await import('@/features/employees/EmployeeFormDialog')

// Sem mockReset/mockClear em beforeEach: no Vitest 5 isso faz um teste com
// rejeição já tratada falhar ao final. As asserções usam a diferença de chamadas.
describe('EmployeeFormDialog', () => {
  it('valida campos obrigatórios e formatos', async () => {
    const callsBefore = createEmployee.mock.calls.length
    renderWithProviders(<EmployeeFormDialog open onOpenChange={vi.fn()} />)
    await userEvent.type(screen.getByLabelText('Admissão (opcional)'), '31022025')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(
      await screen.findByText('Nome completo deve ter ao menos 2 caracteres.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Data inválida. Use DD/MM/AAAA.')).toBeInTheDocument()
    expect(createEmployee.mock.calls.length).toBe(callsBefore)
  })

  it('aplica máscara DD/MM/AAAA e envia dados normalizados', async () => {
    createEmployee.mockResolvedValue(undefined)
    const callsBefore = createEmployee.mock.calls.length
    const onOpenChange = vi.fn()
    renderWithProviders(<EmployeeFormDialog open onOpenChange={onOpenChange} />)

    await userEvent.type(screen.getByLabelText('Nome completo'), 'João da Silva')
    await userEvent.type(screen.getByLabelText('Estabelecimento (opcional)'), '  Tokyo Centro ')
    const hireDate = screen.getByLabelText('Admissão (opcional)')
    await userEvent.type(hireDate, '15012026')
    expect(hireDate).toHaveValue('15/01/2026')
    const weekly = screen.getByLabelText('Carga semanal')
    await userEvent.clear(weekly)
    await userEvent.type(weekly, '3600')
    expect(weekly).toHaveValue('36:00')

    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(createEmployee.mock.calls.length).toBe(callsBefore + 1))
    expect(createEmployee.mock.calls.at(-1)?.[0]).toMatchObject({
      fullName: 'João da Silva',
      establishment: 'Tokyo Centro',
      hireDate: '2026-01-15',
      contractWeekly: 2160,
      status: 'active',
      departmentId: null,
      profileId: null,
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('mostra erro do servidor e mantém o diálogo aberto', async () => {
    createEmployee.mockRejectedValue({
      code: '23505',
      message:
        'duplicate key value violates unique constraint "employees_registration_code_active_key"',
    })
    const onOpenChange = vi.fn()
    renderWithProviders(<EmployeeFormDialog open onOpenChange={onOpenChange} />)
    await userEvent.type(screen.getByLabelText('Nome completo'), 'Maria Souza')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(
      await screen.findByText('Já existe um funcionário com esta matrícula.'),
    ).toBeInTheDocument()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })
})
