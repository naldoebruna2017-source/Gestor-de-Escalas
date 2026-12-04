import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '../test-utils'
import { employeeFixture } from './schedule-fixtures'

const createAbsence = vi.fn()
const attachDocument = vi.fn()
vi.mock('@/services/absences.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/absences.service')>()),
  createAbsence: (...args: unknown[]) => createAbsence(...args),
  attachDocument: (...args: unknown[]) => attachDocument(...args),
}))
vi.mock('@/services/employees.service', () => ({
  listEmployees: vi.fn().mockResolvedValue([employeeFixture('e1', 'Ana Lima')]),
}))
const toastWarning = vi.fn()
vi.mock('sonner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('sonner')>()),
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: (...args: unknown[]) => toastWarning(...args),
  },
}))

const { AbsenceFormDialog } = await import('@/features/absences/AbsenceFormDialog')

async function fillForm() {
  await userEvent.click(screen.getByRole('combobox', { name: 'Funcionário' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Ana Lima' }))
  await userEvent.click(screen.getByRole('radio', { name: 'Atestado' }))
  await userEvent.type(screen.getByLabelText('Início'), '05012027')
  await userEvent.type(screen.getByLabelText('Término'), '07012027')
}

describe('AbsenceFormDialog', () => {
  it('registra aprovada, informa a duração e envia o comprovante', async () => {
    createAbsence.mockImplementation(async (row) => ({ id: 'novo', document_path: null, ...row }))
    attachDocument.mockResolvedValue('e1/novo/x.pdf')
    const onOpenChange = vi.fn()
    renderWithProviders(<AbsenceFormDialog open onOpenChange={onOpenChange} />)

    await fillForm()
    expect(screen.getByText('3 dia(s) corrido(s)')).toBeInTheDocument()
    const file = new File(['%PDF'], 'atestado.pdf', { type: 'application/pdf' })
    await userEvent.upload(screen.getByLabelText(/Selecionar PDF/), file)
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(createAbsence).toHaveBeenCalledWith(
      expect.objectContaining({
        employee_id: 'e1',
        absence_type: 'medical_leave',
        start_date: '2027-01-05',
        end_date: '2027-01-07',
        status: 'approved',
      }),
    )
    expect(attachDocument).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'novo', employee_id: 'e1' }),
      file,
    )
  })

  it('recusa arquivo inválido antes do envio', async () => {
    renderWithProviders(<AbsenceFormDialog open onOpenChange={vi.fn()} />)
    await userEvent.upload(
      screen.getByLabelText(/Selecionar PDF/),
      new File(['x'], 'planilha.xlsx', { type: 'application/vnd.ms-excel' }),
      { applyAccept: false },
    )
    expect(screen.getByText('Envie um PDF ou imagem (JPG, PNG, WEBP).')).toBeInTheDocument()
  })

  it('salva a ausência e avisa quando só o comprovante falha', async () => {
    createAbsence.mockImplementation(async (row) => ({ id: 'novo2', document_path: null, ...row }))
    attachDocument.mockImplementation(() => Promise.reject(new Error('rede')))
    const onOpenChange = vi.fn()
    renderWithProviders(<AbsenceFormDialog open onOpenChange={onOpenChange} />)
    await fillForm()
    await userEvent.upload(
      screen.getByLabelText(/Selecionar PDF/),
      new File(['%PDF'], 'a.pdf', { type: 'application/pdf' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(toastWarning).toHaveBeenCalledWith(
      expect.stringContaining('Ausência salva, mas o comprovante não foi enviado'),
    )
  })
})
