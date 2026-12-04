/**
 * Indicadores do dashboard calculados a partir dos dados reais.
 * Função pura: recebe os registros já carregados e devolve o modelo da tela.
 */
import type { AbsenceWithEmployee } from '@/services/absences.service'
import type { EmployeeWithRelations } from '@/services/employees.service'
import type { ScheduleEntry, SchedulePeriod } from '@/services/schedules.service'
import type { ScheduleEntryType } from '@/types/domain'
import { formatWeekday } from '@/utils/datetime'
import { summarizeWeek, type RuleEntry } from '@/utils/schedule-rules'
import { compareText } from '@/utils/text'

export type DashboardAlert = {
  id: 'no_period' | 'draft' | 'unpublished' | 'pending_absences'
  message: string
  href: string
}

export type TodayShift = {
  id: string
  employee: string
  position: string
  type: ScheduleEntryType
  start: string | null
  end: string | null
  breakMinutes: number
  special: boolean
}

export type DailyHours = { day: string; dayLong: string; hours: number }

export type DashboardModel = {
  activeEmployees: number
  onLeaveEmployees: number
  scheduledToday: number
  overnightToday: number
  absentToday: number
  weeklyNetMinutes: number
  weeklyContractMinutes: number
  dailyHours: DailyHours[]
  todayShifts: TodayShift[]
  upcomingAbsences: AbsenceWithEmployee[]
  pendingAbsences: number
  alerts: DashboardAlert[]
}

export type DashboardInput = {
  today: string
  weekDates: string[]
  employees: EmployeeWithRelations[]
  period: SchedulePeriod | null
  entries: ScheduleEntry[]
  absences: AbsenceWithEmployee[]
}

function toRule(entry: ScheduleEntry): RuleEntry {
  return {
    id: entry.id,
    employeeId: entry.employee_id,
    workDate: entry.work_date,
    entryType: entry.entry_type,
    startTime: entry.start_time,
    endTime: entry.end_time,
    breakMinutes: entry.break_minutes,
  }
}

export function buildDashboardModel(input: DashboardInput): DashboardModel {
  const { today, weekDates, employees, period, absences } = input
  const current = employees.filter((employee) => !employee.deleted_at)
  const active = current.filter((employee) => employee.status === 'active')
  const byId = new Map(employees.map((employee) => [employee.id, employee]))

  // Somente lançamentos do período vigente (o intervalo pode trazer o dia anterior).
  const entries = period ? input.entries.filter((entry) => entry.period_id === period.id) : []
  const todayEntries = entries.filter((entry) => entry.work_date === today)
  const todayWork = todayEntries.filter((entry) => entry.entry_type === 'work')

  const approvedToday = absences.filter(
    (absence) =>
      absence.status === 'approved' && absence.start_date <= today && absence.end_date >= today,
  )
  const absentIds = new Set([
    ...todayEntries
      .filter((entry) => entry.entry_type !== 'work')
      .map((entry) => entry.employee_id),
    ...approvedToday.map((absence) => absence.employee_id),
  ])

  const summaries = summarizeWeek(entries.map(toRule), weekDates)
  const weeklyNet = [...summaries.values()].reduce((sum, item) => sum + item.netMinutes, 0)

  const dailyHours = weekDates.map((date) => {
    const daily = summarizeWeek(entries.map(toRule), [date])
    const minutes = [...daily.values()].reduce((sum, item) => sum + item.netMinutes, 0)
    const weekday = formatWeekday(date)
    return {
      day: formatWeekday(date, 'short').replace(/^./, (c) => c.toUpperCase()),
      dayLong: weekday.charAt(0).toUpperCase() + weekday.slice(1),
      hours: Math.round((minutes / 60) * 10) / 10,
    }
  })

  const todayShifts: TodayShift[] = todayEntries
    .map((entry) => {
      const employee = byId.get(entry.employee_id)
      return {
        id: entry.id,
        employee: employee?.display_name ?? employee?.full_name ?? 'Funcionário',
        position: employee?.position?.name ?? '—',
        type: entry.entry_type,
        start: entry.start_time,
        end: entry.end_time,
        breakMinutes: entry.break_minutes,
        special: entry.is_special,
      }
    })
    .sort((a, b) =>
      a.type === 'work' && b.type !== 'work'
        ? -1
        : a.type !== 'work' && b.type === 'work'
          ? 1
          : (a.start ?? '').localeCompare(b.start ?? '') || compareText(a.employee, b.employee),
    )

  const pending = absences.filter((absence) => absence.status === 'pending')
  const upcoming = absences
    .filter(
      (absence) =>
        (absence.status === 'pending' || absence.status === 'approved') &&
        absence.end_date >= today,
    )
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .slice(0, 6)

  const alerts: DashboardAlert[] = []
  if (!period) {
    alerts.push({
      id: 'no_period',
      message: 'A escala desta semana ainda não foi criada.',
      href: '/escalas',
    })
  } else if (period.status === 'draft') {
    alerts.push({
      id: 'draft',
      message: 'A escala desta semana ainda não foi publicada.',
      href: '/escalas',
    })
  } else if (period.has_unpublished_changes) {
    alerts.push({
      id: 'unpublished',
      message: 'Há alterações na escala desta semana que não foram publicadas.',
      href: '/escalas',
    })
  }
  if (pending.length > 0) {
    alerts.push({
      id: 'pending_absences',
      message: `${pending.length} ausência(s) aguardando aprovação.`,
      href: '/ausencias',
    })
  }

  return {
    activeEmployees: active.length,
    onLeaveEmployees: current.filter((employee) => employee.status === 'on_leave').length,
    scheduledToday: new Set(todayWork.map((entry) => entry.employee_id)).size,
    overnightToday: new Set(
      todayWork.filter((entry) => entry.is_overnight).map((entry) => entry.employee_id),
    ).size,
    absentToday: absentIds.size,
    weeklyNetMinutes: weeklyNet,
    weeklyContractMinutes: active.reduce(
      (sum, employee) => sum + employee.contract_weekly_minutes,
      0,
    ),
    dailyHours,
    todayShifts,
    upcomingAbsences: upcoming,
    pendingAbsences: pending.length,
    alerts,
  }
}
