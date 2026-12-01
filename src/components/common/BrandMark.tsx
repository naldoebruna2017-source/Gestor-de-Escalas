import { CalendarClock } from 'lucide-react'

import { cn } from '@/lib/utils'

export function BrandMark({
  collapsed = false,
  className,
}: {
  collapsed?: boolean
  className?: string
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-special/15 text-special ring-1 ring-special/30">
        <CalendarClock className="size-4.5" aria-hidden />
      </div>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold tracking-tight text-foreground">
            Gestor de Escalas
          </p>
          <p className="truncate text-[11px] text-muted-foreground">CLT · Operação</p>
        </div>
      )}
    </div>
  )
}
