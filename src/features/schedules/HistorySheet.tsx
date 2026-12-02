import { History, Minus, Pencil, Plus, Send } from 'lucide-react'

import { QueryErrorAlert } from '@/components/common/QueryErrorAlert'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { describeHistoryEvent } from '@/features/schedules/history'
import { usePeriodHistory } from '@/features/schedules/queries'
import type { SchedulePeriod } from '@/services/schedules.service'
import { formatDateTime } from '@/utils/datetime'
import { formatWeekRange } from '@/utils/week'

function EventIcon({ table, action, title }: { table: string; action: string; title: string }) {
  const className = 'size-3.5'
  if (table === 'schedule_periods' && title.startsWith('Publicou'))
    return <Send className={`${className} text-success`} />
  if (action === 'insert') return <Plus className={`${className} text-success`} />
  if (action === 'delete') return <Minus className={`${className} text-day-off`} />
  return <Pencil className={`${className} text-special`} />
}

export function HistorySheet({
  period,
  open,
  onOpenChange,
}: {
  period: SchedulePeriod
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const history = usePeriodHistory(period.id, open)
  const events = (history.data ?? [])
    .map((event) => ({ event, description: describeHistoryEvent(event) }))
    .filter((item) => item.description !== null)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle className="flex items-center gap-2">
            <History className="size-4" aria-hidden />
            Histórico de alterações
          </SheetTitle>
          <SheetDescription>{formatWeekRange(period.start_date, period.end_date)}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4">
          {history.error ? (
            <QueryErrorAlert error={history.error} onRetry={() => history.refetch()} />
          ) : history.isPending ? (
            <div className="space-y-3">
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton key={index} className="h-12 w-full" />
              ))}
            </div>
          ) : events.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma alteração registrada.</p>
          ) : (
            <ol className="relative space-y-4 border-l pl-5">
              {events.map(({ event, description }) => (
                <li key={event.id} className="relative">
                  <span className="absolute top-0.5 -left-[27px] flex size-5 items-center justify-center rounded-full border bg-card">
                    <EventIcon
                      table={event.table_name}
                      action={event.action}
                      title={description!.title}
                    />
                  </span>
                  <p className="text-sm">{description!.title}</p>
                  {description!.detail && (
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {description!.detail}
                    </p>
                  )}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {event.actor_name} ·{' '}
                    <span className="tabular-nums">{formatDateTime(event.created_at)}</span>
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
