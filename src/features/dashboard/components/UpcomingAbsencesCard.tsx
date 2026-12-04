import { CalendarOff } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { ABSENCE_STATUS_META } from '@/features/absences/absence-labels'
import { EntryTypeBadge } from '@/features/dashboard/components/EntryTypeBadge'
import type { AbsenceWithEmployee } from '@/services/absences.service'
import { formatDate } from '@/utils/datetime'

export function UpcomingAbsencesCard({ absences }: { absences: AbsenceWithEmployee[] }) {
  return (
    <Card className="h-full gap-4">
      <CardHeader>
        <CardTitle>Próximas ausências</CardTitle>
        <CardDescription>Em andamento e próximos 30 dias</CardDescription>
        <CardAction>
          <Button asChild variant="ghost" size="sm">
            <Link to="/ausencias">Ver todas</Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {absences.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarOff className="size-4" aria-hidden />
            Nenhuma ausência prevista.
          </p>
        ) : (
          <ul className="space-y-3">
            {absences.map((absence) => {
              const range =
                absence.start_date === absence.end_date
                  ? formatDate(absence.start_date)
                  : `${formatDate(absence.start_date)} a ${formatDate(absence.end_date)}`
              return (
                <li
                  key={absence.id}
                  className="flex items-center justify-between gap-3 rounded-lg border bg-background/40 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {absence.employee?.full_name ?? '—'}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">{range}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <EntryTypeBadge type={absence.absence_type} />
                    {absence.status === 'pending' && (
                      <Badge variant={ABSENCE_STATUS_META.pending.variant} className="text-[10px]">
                        {ABSENCE_STATUS_META.pending.label}
                      </Badge>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
