import { useMemo } from 'react'
import { CalendarClock, ChevronLeft, ChevronRight, Moon, StickyNote, UserX } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'

import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { QueryErrorAlert } from '@/components/common/QueryErrorAlert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ABSENCE_STATUS_META, absenceTypeLabel } from '@/features/absences/absence-labels'
import { useAuth } from '@/features/auth/use-auth'
import { useMyAbsences, useMyEmployee, useMyPublishedEntries } from '@/features/my-schedule/queries'
import { usePeriodContaining } from '@/features/schedules/queries'
import { ENTRY_CHIP_CLASSES } from '@/features/schedules/entry-styles'
import { useBusinessSettings } from '@/features/settings/use-business-settings'
import { cn } from '@/lib/utils'
import type { MyPublishedEntry } from '@/services/my-schedule.service'
import {
  capitalize,
  formatDate,
  formatDateTime,
  formatDuration,
  formatShiftRange,
  formatWeekday,
  parseIsoDate,
  todayInAppZone,
} from '@/utils/datetime'
import { ENTRY_TYPE_META } from '@/utils/schedule'
import { summarizeWeek } from '@/utils/schedule-rules'
import { addDaysIso, formatWeekRange, weekDates, weekStartFor } from '@/utils/week'

function EntryCard({ entry }: { entry: MyPublishedEntry }) {
  const tone = entry.entry_type === 'work' && entry.is_special ? 'special' : entry.entry_type
  return (
    <div className={cn('space-y-1 rounded-lg border px-3 py-2', ENTRY_CHIP_CLASSES[tone])}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold tabular-nums">
          {entry.entry_type === 'work' && entry.start_time && entry.end_time
            ? formatShiftRange(entry.start_time, entry.end_time)
            : ENTRY_TYPE_META[entry.entry_type].label}
        </span>
        {entry.is_overnight && <Moon className="size-4" aria-label="Termina no dia seguinte" />}
      </div>
      {entry.entry_type === 'work' && (
        <p className="text-xs opacity-90">
          {[
            entry.shift_template?.name,
            entry.break_minutes > 0 ? `intervalo de ${formatDuration(entry.break_minutes)}` : null,
            entry.is_special ? 'horário especial' : null,
          ]
            .filter(Boolean)
            .join(' · ') || 'Trabalho'}
        </p>
      )}
      {entry.notes && (
        <p className="flex items-start gap-1 text-xs text-foreground/80">
          <StickyNote className="mt-0.5 size-3 shrink-0" aria-hidden />
          {entry.notes}
        </p>
      )}
    </div>
  )
}

export default function MySchedulePage() {
  const { user } = useAuth()
  const settings = useBusinessSettings()
  const [params, setParams] = useSearchParams()
  const today = todayInAppZone()

  const requested = params.get('semana')
  const anchor = requested && parseIsoDate(requested) ? requested : today
  const weekStart = weekStartFor(anchor, settings.data?.week_starts_on ?? 1)
  const dates = useMemo(() => weekDates(weekStart), [weekStart])
  const weekEnd = dates[dates.length - 1] as string

  const employee = useMyEmployee(user?.id)
  const period = usePeriodContaining(settings.data ? weekStart : null)
  const entries = useMyPublishedEntries(employee.data?.id, weekStart, weekEnd)
  const absences = useMyAbsences(employee.data?.id, today)

  const byDate = useMemo(() => {
    const map = new Map<string, MyPublishedEntry[]>()
    for (const entry of entries.data ?? []) {
      map.set(entry.work_date, [...(map.get(entry.work_date) ?? []), entry])
    }
    return map
  }, [entries.data])

  const summary = useMemo(() => {
    if (!employee.data) return undefined
    const night = settings.data
      ? { start: settings.data.night_period_start, end: settings.data.night_period_end }
      : undefined
    return summarizeWeek(
      (entries.data ?? []).map((entry) => ({
        id: entry.id,
        employeeId: entry.employee_id,
        workDate: entry.work_date,
        entryType: entry.entry_type,
        startTime: entry.start_time,
        endTime: entry.end_time,
        breakMinutes: entry.break_minutes,
      })),
      dates,
      night,
    ).get(employee.data.id)
  }, [entries.data, dates, settings.data, employee.data])

  function goToWeek(offset: number) {
    setParams({ semana: addDaysIso(weekStart, offset) }, { replace: true })
  }

  const error = settings.error ?? employee.error ?? period.error ?? entries.error
  const loading =
    settings.isPending || employee.isPending || (Boolean(employee.data) && period.isPending)
  const published = period.data && period.data.status !== 'draft' ? period.data : null

  return (
    <div className="space-y-5">
      <PageHeader
        title="Minha escala"
        description={`Semana de ${formatWeekRange(weekStart, weekEnd)}`}
        actions={
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              onClick={() => goToWeek(-7)}
              aria-label="Semana anterior"
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button
              variant="outline"
              onClick={() => setParams({}, { replace: true })}
              disabled={dates.includes(today)}
            >
              Hoje
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => goToWeek(7)}
              aria-label="Próxima semana"
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        }
      />

      {error ? (
        <QueryErrorAlert error={error} />
      ) : loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
      ) : !employee.data ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={UserX}
              title="Acesso não vinculado a um funcionário"
              description="Seu login ainda não foi associado ao seu cadastro. Procure o gerente."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          {!published ? (
            <Card>
              <CardContent>
                <EmptyState
                  icon={CalendarClock}
                  title="Escala ainda não publicada"
                  description="A gerência ainda não publicou a escala desta semana. Você será notificado quando ela estiver disponível."
                />
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge variant="success">Publicada · v{published.published_version}</Badge>
                  {published.published_at && (
                    <span className="text-xs text-muted-foreground">
                      em {formatDateTime(published.published_at)}
                    </span>
                  )}
                </div>
                <p className="text-sm tabular-nums">
                  <strong>{formatDuration(summary?.netMinutes ?? 0)}</strong>
                  <span className="text-muted-foreground"> na semana</span>
                  {summary && summary.nightMinutes > 0 && (
                    <span className="text-muted-foreground">
                      {' '}
                      · {formatDuration(summary.nightMinutes)} noturnas
                    </span>
                  )}
                </p>
              </div>

              <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Dias da semana">
                {dates.map((date) => {
                  const dayEntries = byDate.get(date) ?? []
                  const isToday = date === today
                  return (
                    <li
                      key={date}
                      className={cn(
                        'space-y-2 rounded-xl border bg-card p-3',
                        isToday && 'border-special/60 ring-1 ring-special/30',
                      )}
                      aria-current={isToday ? 'date' : undefined}
                    >
                      <p className="flex items-baseline justify-between text-sm">
                        <span className="font-medium">{capitalize(formatWeekday(date))}</span>
                        <span
                          className={cn(
                            'tabular-nums',
                            isToday ? 'text-special' : 'text-muted-foreground',
                          )}
                        >
                          {formatDate(date)}
                        </span>
                      </p>
                      {dayEntries.length > 0 ? (
                        dayEntries.map((entry) => <EntryCard key={entry.id} entry={entry} />)
                      ) : (
                        <p className="py-2 text-sm text-muted-foreground">Sem lançamento</p>
                      )}
                    </li>
                  )
                })}
              </ol>
            </>
          )}

          <Card className="gap-3">
            <CardHeader>
              <CardTitle>Minhas ausências</CardTitle>
              <CardDescription>Em andamento e futuras.</CardDescription>
            </CardHeader>
            <CardContent>
              {absences.error ? (
                <QueryErrorAlert error={absences.error} />
              ) : (absences.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma ausência registrada.</p>
              ) : (
                <ul className="divide-y">
                  {(absences.data ?? []).map((absence) => {
                    const status = ABSENCE_STATUS_META[absence.status]
                    return (
                      <li
                        key={absence.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                      >
                        <span>
                          <span className="font-medium">
                            {absenceTypeLabel(absence.absence_type)}
                          </span>
                          <span className="text-muted-foreground tabular-nums">
                            {' · '}
                            {absence.start_date === absence.end_date
                              ? formatDate(absence.start_date)
                              : `${formatDate(absence.start_date)} a ${formatDate(absence.end_date)}`}
                          </span>
                        </span>
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
