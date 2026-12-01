import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import LoginPage from '@/features/auth/LoginPage'

import { buildAuth, renderWithProviders } from '../test-utils'

const unauthenticated = (signIn = vi.fn().mockResolvedValue(undefined)) =>
  buildAuth({ status: 'unauthenticated', role: null, signIn })

describe('LoginPage', () => {
  it('valida os campos antes de enviar', async () => {
    const auth = unauthenticated()
    renderWithProviders(<LoginPage />, { auth, route: '/login' })

    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('Informe o email.')).toBeInTheDocument()
    expect(screen.getByText('Informe a senha.')).toBeInTheDocument()
    expect(auth.signIn).not.toHaveBeenCalled()
  })

  it('envia credenciais normalizadas', async () => {
    const auth = unauthenticated()
    renderWithProviders(<LoginPage />, { auth, route: '/login' })

    await userEvent.type(screen.getByLabelText('Email'), ' gerente@bar.com ')
    await userEvent.type(screen.getByLabelText('Senha'), 'SenhaForte123')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    await waitFor(() =>
      expect(auth.signIn).toHaveBeenCalledWith('gerente@bar.com', 'SenhaForte123'),
    )
  })

  it('exibe a mensagem de erro do servidor', async () => {
    const signIn = vi.fn().mockRejectedValue(new Error('Email ou senha incorretos.'))
    renderWithProviders(<LoginPage />, { auth: unauthenticated(signIn), route: '/login' })

    await userEvent.type(screen.getByLabelText('Email'), 'gerente@bar.com')
    await userEvent.type(screen.getByLabelText('Senha'), 'errada')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Email ou senha incorretos.')
  })
})
