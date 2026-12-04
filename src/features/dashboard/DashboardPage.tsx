import { useMemo } from 'react'
import { AlertTriangle, CalendarCheck, CalendarOff, ChevronRight, Clock, Users } from 'lucide-react'
import { Link } from 'react-router-dom'

import { PageHeader } from '@/components/common/PageHeader'
import { QueryErrorAlert } from '@/components/common/QueryErrorAlert'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useAbsences } from '@/features/absences/queries'
import { useAuth } from '@/features/auth/use-auth'
import { EntryTypeLegend } from '@/features/dashboard/components/EntryTypeBadge'
import { StatCard } from '@/features/dashboard/components/StatCard'
import { TodayShiftsCard } from '@/features/dashboard/components/TodayShiftsCard'
import { UpcomingAbsencesCard } from '@/features/dashboard/components/UpcomingAbsencesCard'
import { WeeklyHoursChart } from '@/features/dashboard/components/WeeklyHoursChart'
import { buildDashboardModel } from '@/features/dashboard/dashboard-model'
import { useEmployees } from '@/features/employees/queries'
import { useEntriesInRange, usePeriodContaining } from '@/features/schedules/queries'
import { useBusinessSettings } from '@/features/settings/use-business-settings'
import { formatDuration, todayInAppZone } from '@/utils/datetime'
import { addDaysIso, weekDates, weekStartFor } from '@/utils/week'

function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('pt-BR', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'America/Sao_Paulo',
    }).format(new Date()),
  )
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

export default function DashboardPage() {
  const { profile } = useAuth()
  const firstName = profile?.full_name.split(' ')[0]
  const today = todayInAppZone()

  const settings = useBusinessSettings()
  const weekStart = settings.data ? weekStartFor(today, settings.data.week_starts_on) : null
  const period = usePeriodContaining(weekStart)
  const rangeStart = period.data?.start_date ?? weekStart
  const rangeEnd = period.data?.end_date ?? (weekStart ? addDaysIso(weekStart, 6) : null)
  const entries = useEntriesInRange(rangeStart, rangeEnd)
  const employees = useEmployees()
  const absences = useAbsences(today, addDaysIso(today, 30))

  const model = useMemo(() => {
    if (!rangeStart || !employees.data || !absences.data || period.isPending) return null
    return buildDashboardModel({
      today,
      weekDates: weekDates(rangeStart),
      employees: employees.data,
      period: period.data ?? null,
      entries: entries.data ?? [],
      absences: absences.data,
    })
  }, [
    today,
    rangeStart,
    employees.data,
    absences.data,
    period.isPending,
    period.data,
    entries.data,
  ])

  const error = settings.error ?? period.error ?? entries.error ?? employees.error ?? absences.error

  return (
    <div className="space-y-6">
      <PageHeader
        title={firstName ? `${greeting()}, ${firstName}` : greeting()}
        description="Visão geral da operação e da escala da semana."
      />

      {error ? (
        <QueryErrorAlert error={error} />
      ) : !model ? (
        <div className="space-y-4" role="status" aria-label="Carregando indicadores">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-28" />
            ))}
          </div>
          <Skeleton className="h-72" />
        </div>
      ) : (
        <>
          {model.alerts.length > 0 && (
            <section aria-label="Pendências" className="grid gap-2 md:grid-cols-2">
              {model.alerts.map((alert) => (
                <Link
                  key={alert.id}
                  to={alert.href}
                  className="flex items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning-muted/60 px-4 py-3 text-sm transition-colors hover:bg-warning-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden />
                    {alert.message}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              ))}
            </section>
          )}

          <section
            aria-label="Indicadores"
            className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
          >
            <StatCard
              label="Funcionários ativos"
              value={String(model.activeEmployees)}
              hint={
                model.onLeaveEmployees > 0
                  ? `${model.onLeaveEmployees} afastado(s)`
                  : 'Nenhum afastado'
              }
              icon={Users}
              tone="neutral"
            />
            <StatCard
              label="Escalados hoje"
              value={String(model.scheduledToday)}
              hint={
                model.overnightToday > 0
                  ? `${model.overnightToday} até depois da meia-noite`
                  : 'Sem virada de turno'
              }
              icon={CalendarCheck}
              tone="success"
            />
            <StatCard
              label="Ausentes hoje"
              value={String(model.absentToday)}
              hint="Folgas, férias e atestados"
              icon={CalendarOff}
              tone="dayOff"
            />
            <StatCard
              label="Horas na semana"
              value={formatDuration(model.weeklyNetMinutes)}
              hint={`de ${formatDuration(model.weeklyContractMinutes)} contratadas`}
              icon={Clock}
              tone="special"
            />
          </section>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="gap-4 lg:col-span-3">
              <CardHeader>
                <CardTitle>Horas planejadas por dia</CardTitle>
                <CardDescription>
                  Semana atual · soma das jornadas líquidas (rascunho)
                </CardDescription>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {model.weeklyNetMinutes === 0 ? (
                  <p className="py-16 text-center text-sm text-muted-foreground">
                    Nenhuma jornada lançada nesta semana.
                  </p>
                ) : (
                  <WeeklyHoursChart data={model.dailyHours} />
                )}
              </CardContent>
            </Card>
            <div className="lg:col-span-2">
              <UpcomingAbsencesCard absences={model.upcomingAbsences} />
            </div>
          </div>

          <TodayShiftsCard
            shifts={model.todayShifts}
            isDraft={Boolean(
              period.data &&
              (period.data.status === 'draft' || period.data.has_unpublished_changes),
            )}
          />

          <Card className="gap-3">
            <CardHeader>
              <CardTitle className="text-sm">Legenda</CardTitle>
              <CardDescription>
                Cores padronizadas para os tipos de lançamento da escala.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <EntryTypeLegend />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
