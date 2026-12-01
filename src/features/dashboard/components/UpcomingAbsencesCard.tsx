import { addDays } from 'date-fns'

import { DemoBadge } from '@/components/common/DemoDataNotice'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { EntryTypeBadge } from '@/features/dashboard/components/EntryTypeBadge'
import type { DemoAbsence } from '@/features/dashboard/demo-data'
import { formatDate, parseIsoDate, todayInAppZone } from '@/utils/datetime'

function dateFromOffset(offset: number): string {
  const today = parseIsoDate(todayInAppZone()) ?? new Date()
  return formatDate(addDays(today, offset))
}

export function UpcomingAbsencesCard({ absences }: { absences: DemoAbsence[] }) {
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Próximas ausências</CardTitle>
        <CardDescription>Próximos 30 dias</CardDescription>
        <CardAction>
          <DemoBadge />
        </CardAction>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {absences.map((absence) => {
            const start = dateFromOffset(absence.startOffset)
            const end = dateFromOffset(absence.endOffset)
            return (
              <li
                key={absence.id}
                className="flex items-center justify-between gap-3 rounded-lg border bg-background/40 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{absence.employee}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {start === end ? start : `${start} a ${end}`}
                  </p>
                </div>
                <EntryTypeBadge type={absence.type} />
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
