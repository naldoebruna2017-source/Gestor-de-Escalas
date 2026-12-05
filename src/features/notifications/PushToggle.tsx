import { useEffect, useState } from 'react'
import { BellOff, BellRing, Loader2, Smartphone } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { toUserMessage } from '@/lib/errors'
import {
  getCurrentSubscription,
  getPushSupport,
  subscribeThisDevice,
  unsubscribeThisDevice,
} from '@/lib/push'
import { registerPushSubscription, unregisterPushSubscription } from '@/services/push.service'

type State = 'loading' | 'on' | 'off'

/** Ativa/desativa as notificações no aparelho (celular ou computador). */
export function PushToggle() {
  const support = getPushSupport()
  const [state, setState] = useState<State>('loading')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (support !== 'supported') return
    let active = true
    getCurrentSubscription()
      .then(async (subscription) => {
        if (!active) return
        if (!subscription) {
          setState('off')
          return
        }
        // Garante que a inscrição local está gravada para o usuário atual.
        setState('on')
        await registerPushSubscription({
          endpoint: subscription.endpoint,
          p256dh: subscription.toJSON().keys?.p256dh ?? '',
          auth: subscription.toJSON().keys?.auth ?? '',
        }).catch(() => undefined)
      })
      .catch(() => active && setState('off'))
    return () => {
      active = false
    }
  }, [support])

  if (support === 'disabled') return null

  if (support === 'ios-needs-install') {
    return (
      <p className="flex gap-2 text-xs text-muted-foreground">
        <Smartphone className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Para receber avisos no iPhone: toque em <strong>Compartilhar</strong> →{' '}
          <strong>Adicionar à Tela de Início</strong> e abra o app pelo ícone (iOS 16.4 ou mais
          recente).
        </span>
      </p>
    )
  }

  if (support === 'unsupported') {
    return (
      <p className="text-xs text-muted-foreground">
        Este navegador não aceita notificações no aparelho.
      </p>
    )
  }

  async function enable() {
    setBusy(true)
    try {
      const keys = await subscribeThisDevice()
      await registerPushSubscription(keys)
      setState('on')
      toast.success('Notificações ativadas neste aparelho.')
    } catch (error) {
      toast.error(toUserMessage(error, 'Não foi possível ativar as notificações.'))
    } finally {
      setBusy(false)
    }
  }

  async function disable() {
    setBusy(true)
    try {
      const endpoint = await unsubscribeThisDevice()
      if (endpoint) await unregisterPushSubscription(endpoint)
      setState('off')
      toast.success('Notificações desativadas neste aparelho.')
    } catch (error) {
      toast.error(toUserMessage(error, 'Não foi possível desativar as notificações.'))
    } finally {
      setBusy(false)
    }
  }

  const denied = typeof Notification !== 'undefined' && Notification.permission === 'denied'
  return (
    <div className="space-y-1.5">
      {state === 'on' ? (
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          disabled={busy}
          onClick={() => void disable()}
        >
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <BellOff aria-hidden />}
          Desativar notificações neste aparelho
        </Button>
      ) : (
        <Button
          size="sm"
          className="w-full"
          disabled={busy || state === 'loading' || denied}
          onClick={() => void enable()}
        >
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <BellRing aria-hidden />}
          Ativar notificações neste aparelho
        </Button>
      )}
      <p className="text-[11px] text-muted-foreground">
        {denied
          ? 'As notificações estão bloqueadas no navegador. Libere nas configurações do site e recarregue a página.'
          : 'Avisa com o som do aparelho mesmo com o app fechado.'}
      </p>
    </div>
  )
}
