import { CalendarCheck, CalendarOff, Clock, Users } from 'lucide-react'

import { DemoBadge, DemoDataNotice } from '@/components/common/DemoDataNotice'
import { PageHeader } from '@/components/common/PageHeader'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { EntryTypeLegend } from '@/features/dashboard/components/EntryTypeBadge'
import { StatCard } from '@/features/dashboard/components/StatCard'
import { TodayShiftsCard } from '@/features/dashboard/components/TodayShiftsCard'
import { UpcomingAbsencesCard } from '@/features/dashboard/components/UpcomingAbsencesCard'
import { WeeklyHoursChart } from '@/features/dashboard/components/WeeklyHoursChart'
import {
  demoStats,
  demoTodayShifts,
  demoUpcomingAbsences,
  demoWeeklyHours,
  type DemoStat,
} from '@/features/dashboard/demo-data'
import { useAuth } from '@/features/auth/use-auth'

const STAT_PRESENTATION: Record<
  DemoStat['key'],
  { icon: typeof Users; tone: 'success' | 'dayOff' | 'special' | 'neutral' }
> = {
  active: { icon: Users, tone: 'neutral' },
  scheduledToday: { icon: CalendarCheck, tone: 'success' },
  offToday: { icon: CalendarOff, tone: 'dayOff' },
  weeklyHours: { icon: Clock, tone: 'special' },
}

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

  return (
    <div className="space-y-6">
      <PageHeader
        title={firstName ? `${greeting()}, ${firstName}` : greeting()}
        description="Visão geral da operação e da escala da semana."
      />

      <DemoDataNotice />

      <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {demoStats.map((stat) => {
          const presentation = STAT_PRESENTATION[stat.key]
          return (
            <StatCard
              key={stat.key}
              label={stat.label}
              value={stat.value}
              hint={stat.hint}
              icon={presentation.icon}
              tone={presentation.tone}
            />
          )
        })}
      </section>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="gap-4 lg:col-span-3">
          <CardHeader>
            <CardTitle>Horas planejadas por dia</CardTitle>
            <CardDescription>Semana atual · soma das jornadas líquidas</CardDescription>
            <CardAction>
              <DemoBadge />
            </CardAction>
          </CardHeader>
          <CardContent className="px-3 sm:px-6">
            <WeeklyHoursChart data={demoWeeklyHours} />
          </CardContent>
        </Card>
        <div className="lg:col-span-2">
          <UpcomingAbsencesCard absences={demoUpcomingAbsences} />
        </div>
      </div>

      <TodayShiftsCard shifts={demoTodayShifts} />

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
    </div>
  )
}
