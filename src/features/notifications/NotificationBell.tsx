import { Bell, CalendarCheck, CalendarOff, CheckCheck, Info } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useAuth } from '@/features/auth/use-auth'
import { useNewNotificationAlert, useNotificationsRealtime } from '@/features/notifications/alerts'
import { PushToggle } from '@/features/notifications/PushToggle'
import { useMarkNotificationsRead, useNotifications } from '@/features/notifications/queries'
import { cn } from '@/lib/utils'
import type { AppNotification } from '@/services/notifications.service'
import { formatDateTime } from '@/utils/datetime'

function NotificationIcon({ type }: { type: AppNotification['type'] }) {
  const className = 'mt-0.5 size-4 shrink-0'
  if (type === 'schedule_published' || type === 'schedule_changed') {
    return <CalendarCheck className={cn(className, 'text-success')} aria-hidden />
  }
  if (type === 'absence_updated')
    return <CalendarOff className={cn(className, 'text-vacation')} aria-hidden />
  return <Info className={cn(className, 'text-special')} aria-hidden />
}

export function NotificationBell() {
  const { user } = useAuth()
  const notifications = useNotifications()
  useNotificationsRealtime(user?.id)
  useNewNotificationAlert(notifications.data)
  const markRead = useMarkNotificationsRead()
  const items = notifications.data ?? []
  const unread = items.filter((item) => !item.read_at)

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={
            unread.length > 0 ? `Notificações: ${unread.length} não lida(s)` : 'Notificações'
          }
        >
          <Bell aria-hidden />
          {unread.length > 0 && (
            <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-day-off px-1 text-[10px] leading-4 font-semibold text-white tabular-nums">
              {unread.length > 9 ? '9+' : unread.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">Notificações</p>
          {unread.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              disabled={markRead.isPending}
              onClick={() => markRead.mutate(unread.map((item) => item.id))}
            >
              <CheckCheck aria-hidden />
              Marcar todas como lidas
            </Button>
          )}
        </div>
        {notifications.error ? (
          <p className="px-4 py-6 text-center text-sm text-destructive">
            Não foi possível carregar as notificações.
          </p>
        ) : items.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Nenhuma notificação.
          </p>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto" aria-label="Lista de notificações">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={cn(
                    'flex w-full cursor-pointer gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none',
                    item.read_at && 'opacity-60',
                  )}
                  onClick={() => !item.read_at && markRead.mutate([item.id])}
                  aria-label={`${item.title}${item.read_at ? '' : ' (não lida)'}`}
                >
                  <NotificationIcon type={item.type} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      {item.title}
                      {!item.read_at && (
                        <span className="size-1.5 rounded-full bg-special" aria-hidden />
                      )}
                    </span>
                    {item.body && (
                      <span className="block text-xs text-muted-foreground">{item.body}</span>
                    )}
                    <span className="mt-0.5 block text-[11px] text-muted-foreground tabular-nums">
                      {formatDateTime(item.created_at)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t px-4 py-3">
          <PushToggle />
        </div>
      </PopoverContent>
    </Popover>
  )
}
