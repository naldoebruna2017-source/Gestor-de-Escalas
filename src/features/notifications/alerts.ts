import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { installAudioUnlock, playChime } from '@/lib/chime'
import { queryKeys } from '@/lib/query-keys'
import { supabase } from '@/lib/supabase'
import type { AppNotification } from '@/services/notifications.service'

/**
 * Atualiza o sino na hora em que uma notificação é criada para o usuário
 * (Supabase Realtime; a RLS de leitura continua valendo). Se o tempo real
 * cair, a consulta periódica do sino continua funcionando.
 */
export function useNotificationsRealtime(userId: string | undefined): void {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!userId || !supabase) return
    const client = supabase
    const channel = client
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${userId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all })
        },
      )
      .subscribe()
    return () => {
      void client.removeChannel(channel)
    }
  }, [userId, queryClient])
}

/**
 * Som + aviso na tela quando chegam notificações novas não lidas. A primeira
 * carga não dispara alerta (são notificações antigas).
 */
export function useNewNotificationAlert(items: AppNotification[] | undefined): void {
  const seen = useRef<Set<string> | null>(null)

  useEffect(() => {
    installAudioUnlock()
  }, [])

  useEffect(() => {
    if (!items) return
    if (seen.current === null) {
      seen.current = new Set(items.map((item) => item.id))
      return
    }
    const fresh = items.filter((item) => !item.read_at && !seen.current?.has(item.id))
    for (const item of items) seen.current.add(item.id)
    if (fresh.length === 0) return

    if (document.visibilityState === 'visible') playChime()
    const [first] = fresh
    if (fresh.length === 1 && first) {
      toast.info(first.title, { description: first.body ?? undefined })
    } else {
      toast.info(`${fresh.length} novas notificações`, {
        description: 'Abra o sino para ver todas.',
      })
    }
  }, [items])
}
