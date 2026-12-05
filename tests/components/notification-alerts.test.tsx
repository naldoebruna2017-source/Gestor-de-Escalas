import { renderHook, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppNotification } from '@/services/notifications.service'

const toastInfo = vi.fn()
const toastSuccess = vi.fn()
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    info: (...args: unknown[]) => toastInfo(...args),
    success: (...args: unknown[]) => toastSuccess(...args),
    error: vi.fn(),
  }),
}))
const playChime = vi.fn()
vi.mock('@/lib/chime', () => ({ installAudioUnlock: vi.fn(), playChime: () => playChime() }))

const push = {
  getPushSupport: vi.fn(),
  getCurrentSubscription: vi.fn(),
  subscribeThisDevice: vi.fn(),
  unsubscribeThisDevice: vi.fn(),
}
vi.mock('@/lib/push', () => push)
const registerPushSubscription = vi.fn()
vi.mock('@/services/push.service', () => ({
  registerPushSubscription: (...args: unknown[]) => registerPushSubscription(...args),
  unregisterPushSubscription: vi.fn(),
}))

const { useNewNotificationAlert } = await import('@/features/notifications/alerts')
const { PushToggle } = await import('@/features/notifications/PushToggle')

function notification(id: string, title: string, readAt: string | null = null): AppNotification {
  return {
    id,
    title,
    body: `Corpo ${id}`,
    type: 'schedule_published',
    read_at: readAt,
    push_sent_at: null,
    created_at: '2026-12-05T15:00:00Z',
    data: {},
    recipient_id: 'u',
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('alerta de nova notificação', () => {
  it('não alerta na primeira carga e alerta com som quando chega uma nova', () => {
    const { rerender } = renderHook(({ items }) => useNewNotificationAlert(items), {
      initialProps: { items: [notification('a', 'Antiga')] as AppNotification[] | undefined },
    })
    expect(toastInfo).not.toHaveBeenCalled()

    rerender({ items: [notification('b', 'Escala publicada'), notification('a', 'Antiga')] })
    expect(playChime).toHaveBeenCalledTimes(1)
    expect(toastInfo).toHaveBeenCalledWith('Escala publicada', { description: 'Corpo b' })

    // A mesma lista de novo não repete o alerta.
    rerender({ items: [notification('b', 'Escala publicada'), notification('a', 'Antiga')] })
    expect(playChime).toHaveBeenCalledTimes(1)
  })

  it('agrupa várias novas em um aviso só', () => {
    const { rerender } = renderHook(({ items }) => useNewNotificationAlert(items), {
      initialProps: { items: [] as AppNotification[] },
    })
    rerender({ items: [notification('x', 'X'), notification('y', 'Y')] })
    expect(toastInfo).toHaveBeenCalledWith('2 novas notificações', expect.any(Object))
  })
})

describe('PushToggle', () => {
  it('orienta a instalar o app no iPhone', () => {
    push.getPushSupport.mockReturnValue('ios-needs-install')
    render(<PushToggle />)
    expect(screen.getByText(/Adicionar à Tela de Início/)).toBeInTheDocument()
  })

  it('não aparece sem a chave VAPID configurada', () => {
    push.getPushSupport.mockReturnValue('disabled')
    const { container } = render(<PushToggle />)
    expect(container).toBeEmptyDOMElement()
  })

  it('ativa as notificações e grava a inscrição do aparelho', async () => {
    push.getPushSupport.mockReturnValue('supported')
    push.getCurrentSubscription.mockResolvedValue(null)
    const keys = { endpoint: 'https://push.example.com/1', p256dh: 'p', auth: 'a' }
    push.subscribeThisDevice.mockResolvedValue(keys)
    registerPushSubscription.mockResolvedValue(undefined)

    render(<PushToggle />)
    const button = await screen.findByRole('button', { name: /Ativar notificações/ })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)

    await waitFor(() => expect(registerPushSubscription).toHaveBeenCalledWith(keys))
    expect(
      await screen.findByRole('button', { name: /Desativar notificações/ }),
    ).toBeInTheDocument()
    expect(toastSuccess).toHaveBeenCalledWith('Notificações ativadas neste aparelho.')
  })
})
