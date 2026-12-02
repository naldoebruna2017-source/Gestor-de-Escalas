import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { buildAuth, renderWithProviders } from '../test-utils'

const verifyEmailLink = vi.fn()
const updatePassword = vi.fn()
vi.mock('@/services/auth.service', () => ({
  verifyEmailLink: (...args: unknown[]) => verifyEmailLink(...args),
  updatePassword: (...args: unknown[]) => updatePassword(...args),
}))

const { default: SetPasswordPage } = await import('@/features/auth/SetPasswordPage')
const { RequireAuth } = await import('@/features/auth/RequireAuth')

describe('SetPasswordPage', () => {
  beforeEach(() => {
    verifyEmailLink.mockReset()
    updatePassword.mockReset()
  })

  it('valida o link do convite uma única vez e permite definir a senha', async () => {
    verifyEmailLink.mockResolvedValue(undefined)
    updatePassword.mockResolvedValue(undefined)
    const auth = buildAuth({ role: 'employee', user: { id: 'user-1', email: 'a@b.com' } as never })
    renderWithProviders(
      <Routes>
        <Route path="/definir-senha" element={<SetPasswordPage />} />
        <Route path="/" element={<p>Início</p>} />
      </Routes>,
      { auth, route: '/definir-senha?token_hash=abc123&type=invite' },
    )

    expect(await screen.findByText('Bem-vindo(a)!')).toBeInTheDocument()
    expect(verifyEmailLink).toHaveBeenCalledTimes(1)
    expect(verifyEmailLink).toHaveBeenCalledWith('abc123', 'invite')

    await userEvent.type(screen.getByLabelText('Nova senha'), 'SenhaForte123')
    await userEvent.type(screen.getByLabelText('Confirme a senha'), 'SenhaForte123')
    await userEvent.click(screen.getByRole('button', { name: 'Definir senha' }))

    await waitFor(() => expect(updatePassword).toHaveBeenCalledWith('user-1', 'SenhaForte123'))
    expect(await screen.findByText('Início')).toBeInTheDocument()
  })

  it('informa link inválido ou expirado', async () => {
    verifyEmailLink.mockRejectedValue(
      new Error('Link inválido ou expirado. Solicite um novo ao administrador.'),
    )
    renderWithProviders(<SetPasswordPage />, {
      auth: buildAuth({ status: 'unauthenticated', role: null }),
      route: '/definir-senha?token_hash=velho&type=recovery',
    })
    expect(await screen.findByText(/Link inválido ou expirado/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar ao login' })).toBeInTheDocument()
  })

  it('não aceita tipos de link desconhecidos', async () => {
    renderWithProviders(<SetPasswordPage />, {
      auth: buildAuth({ status: 'unauthenticated', role: null }),
      route: '/definir-senha?token_hash=x&type=magiclink',
    })
    expect(await screen.findByRole('heading', { name: 'Link inválido' })).toBeInTheDocument()
    expect(verifyEmailLink).not.toHaveBeenCalled()
  })
})

describe('RequireAuth', () => {
  it('exige troca de senha antes de liberar o sistema', () => {
    const auth = buildAuth({ role: 'manager' })
    auth.profile = {
      ...(auth.profile as NonNullable<typeof auth.profile>),
      must_change_password: true,
    }
    renderWithProviders(
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/" element={<p>Conteúdo protegido</p>} />
        </Route>
      </Routes>,
      { auth },
    )
    expect(screen.getByText('Defina sua senha')).toBeInTheDocument()
    expect(screen.queryByText('Conteúdo protegido')).not.toBeInTheDocument()
  })
})
