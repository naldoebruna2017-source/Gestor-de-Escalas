import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '../test-utils'

const markNotificationsRead = vi.fn()
vi.mock('@/services/notifications.service', () => ({
  listNotifications: vi.fn().mockResolvedValue([
    {
      id: 'n1',
      type: 'schedule_published',
      title: 'Escala publicada',
      body: 'Escala de 07/12/2026 a 13/12/2026 disponível.',
      read_at: null,
      created_at: '2026-12-05T15:00:00Z',
      data: {},
      recipient_id: 'u',
    },
    {
      id: 'n2',
      type: 'absence_updated',
      title: 'Ausência aprovada',
      body: 'Férias de 04/01/2027 a 18/01/2027.',
      read_at: null,
      created_at: '2026-12-04T15:00:00Z',
      data: {},
      recipient_id: 'u',
    },
    {
      id: 'n3',
      type: 'general',
      title: 'Antiga',
      body: null,
      read_at: '2026-12-01T00:00:00Z',
      created_at: '2026-12-01T00:00:00Z',
      data: {},
      recipient_id: 'u',
    },
  ]),
  markNotificationsRead: (...args: unknown[]) => markNotificationsRead(...args),
}))

const { NotificationBell } = await import('@/features/notifications/NotificationBell')

describe('NotificationBell', () => {
  it('mostra não lidas e marca todas como lidas', async () => {
    markNotificationsRead.mockResolvedValue(undefined)
    renderWithProviders(<NotificationBell />)

    const bell = await screen.findByRole('button', { name: 'Notificações: 2 não lida(s)' })
    await userEvent.click(bell)
    expect(screen.getByText('Ausência aprovada')).toBeInTheDocument()
    expect(screen.getByText('Férias de 04/01/2027 a 18/01/2027.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Marcar todas como lidas/ }))
    await waitFor(() => expect(markNotificationsRead).toHaveBeenCalledWith(['n1', 'n2']))
  })

  it('marca uma notificação ao clicar nela', async () => {
    markNotificationsRead.mockResolvedValue(undefined)
    renderWithProviders(<NotificationBell />)
    await userEvent.click(await screen.findByRole('button', { name: /Notificações/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Escala publicada (não lida)' }))
    await waitFor(() => expect(markNotificationsRead).toHaveBeenCalledWith(['n1']))
  })
})
