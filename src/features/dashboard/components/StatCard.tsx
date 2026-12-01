import type { LucideIcon } from 'lucide-react'

import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

type StatCardProps = {
  label: string
  value: string
  hint?: string
  icon: LucideIcon
  tone?: 'success' | 'dayOff' | 'special' | 'neutral'
}

const toneClasses: Record<NonNullable<StatCardProps['tone']>, string> = {
  success: 'bg-success-muted text-success',
  dayOff: 'bg-day-off-muted text-day-off',
  special: 'bg-special-muted text-special',
  neutral: 'bg-muted text-muted-foreground',
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'neutral' }: StatCardProps) {
  return (
    <Card className="gap-0 py-0">
      <CardContent className="flex items-start justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0 space-y-1">
          <p className="line-clamp-2 text-[11px] leading-snug font-medium tracking-wide text-muted-foreground uppercase sm:text-xs">
            {label}
          </p>
          <p className="text-2xl font-semibold tracking-tight text-foreground tabular-nums sm:text-3xl">
            {value}
          </p>
          {hint && <p className="text-xs leading-snug text-muted-foreground">{hint}</p>}
        </div>
        <div
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg',
            toneClasses[tone],
          )}
        >
          <Icon className="size-4.5" aria-hidden />
        </div>
      </CardContent>
    </Card>
  )
}
