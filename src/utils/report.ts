/**
 * Relatório de jornadas por período. Função pura: recebe lançamentos,
 * ausências aprovadas e cadastros; devolve linhas por funcionário, totais e
 * avisos da CLT.
 */
import type { ScheduleEntryType } from '@/types/domain'
import { nightMinutes, parseIsoDate, shiftDurationMinutes } from '@/utils/datetime'
import {
  absenceOn,
  evaluateAbsenceConflicts,
  evaluateSchedule,
  type RuleAbsence,
  type RuleEntry,
  type RuleSettings,
  type ScheduleWarning,
} from '@/utils/schedule-rules'
import { compareText } from '@/utils/text'
import { addDaysIso, weekDates, weekStartFor } from '@/utils/week'

export const MAX_REPORT_DAYS = 92

/** Tipos de dia sem trabalho contados no relatório (lançamentos e ausências aprovadas). */
export type OffDayType = Exclude<ScheduleEntryType, 'work'>

export const ABSENCE_COLUMNS: OffDayType[] = [
  'day_off',
  'bonus_day_off',
  'vacation',
  'medical_leave',
  'absence',
  'time_bank',
]

export type ReportEmployee = {
  id: string
  name: string
  department: string | null
  contractWeeklyMinutes: number
  hireDate: string | null
  terminationDate: string | null
  archived: boolean
}

export type ReportRow = {
  employeeId: string
  name: string
  department: string | null
  workDays: number
  netMinutes: number
  contractMinutes: number
  balanceMinutes: number
  nightMinutes: number
  sundaysWorked: number
  overtimeDays: number
  absenceDays: Record<OffDayType, number>
  warnings: number
}

export type ReportInput = {
  dates: string[]
  weekStartsOn: number
  employees: ReportEmployee[]
  /** Lançamentos do período; podem incluir o dia anterior (descanso entre jornadas). */
  entries: RuleEntry[]
  absences: RuleAbsence[]
  settings: RuleSettings & { standardDailyMinutes: number; nightStart: string; nightEnd: string }
}

export type Report = {
  rows: ReportRow[]
  totals: Omit<ReportRow, 'employeeId' | 'name' | 'department'>
  warnings: ScheduleWarning[]
  fullWeeks: number
}

const WEEKLY_CODES = new Set(['weekly_contract', 'no_weekly_rest'])

function emptyAbsences(): Record<OffDayType, number> {
  return { day_off: 0, bonus_day_off: 0, vacation: 0, medical_leave: 0, absence: 0, time_bank: 0 }
}

/** Dias do período em que o funcionário estava contratado. */
export function employedDays(employee: ReportEmployee, dates: string[]): number {
  return dates.filter(
    (date) =>
      (!employee.hireDate || date >= employee.hireDate) &&
      (!employee.terminationDate || date <= employee.terminationDate),
  ).length
}

/** Semanas completas (conforme o início configurado) contidas no período. */
export function fullWeeksIn(dates: string[], weekStartsOn: number): string[][] {
  if (dates.length === 0) return []
  const inRange = new Set(dates)
  const weeks: string[][] = []
  for (
    let start = weekStartFor(dates[0] as string, weekStartsOn);
    start <= (dates[dates.length - 1] as string);
    start = addDaysIso(start, 7)
  ) {
    const week = weekDates(start)
    if (week.every((date) => inRange.has(date))) weeks.push(week)
  }
  return weeks
}

export function buildReport(input: ReportInput): Report {
  const { dates, employees, entries, absences, settings } = input
  const inRange = new Set(dates)
  const rangeEntries = entries.filter((entry) => inRange.has(entry.workDate))
  const withEntries = new Set(rangeEntries.map((entry) => entry.employeeId))

  const included = employees
    .filter(
      (employee) =>
        withEntries.has(employee.id) || (!employee.archived && employedDays(employee, dates) > 0),
    )
    .sort((a, b) => {
      if (a.department !== b.department) {
        if (!a.department) return 1
        if (!b.department) return -1
        return compareText(a.department, b.department)
      }
      return compareText(a.name, b.name)
    })

  // Avisos: diários/descanso no período inteiro; semanais por semana completa.
  const ruleEmployees = included.map((employee) => ({
    id: employee.id,
    contractWeeklyMinutes: employee.contractWeeklyMinutes,
  }))
  const weeks = fullWeeksIn(dates, input.weekStartsOn)
  const warnings: ScheduleWarning[] = [
    ...evaluateSchedule(entries, ruleEmployees, dates, settings).filter(
      (warning) => !WEEKLY_CODES.has(warning.code),
    ),
    ...weeks.flatMap((week) =>
      evaluateSchedule(entries, ruleEmployees, week, settings).filter((warning) =>
        WEEKLY_CODES.has(warning.code),
      ),
    ),
    ...evaluateAbsenceConflicts(entries, absences, dates),
  ].filter((warning) => included.some((employee) => employee.id === warning.employeeId))

  const rows: ReportRow[] = included.map((employee) => {
    const own = rangeEntries.filter((entry) => entry.employeeId === employee.id)
    const work = own.filter(
      (entry) => entry.entryType === 'work' && entry.startTime && entry.endTime,
    )

    const dailyNet = new Map<string, number>()
    let net = 0
    let night = 0
    for (const entry of work) {
      const minutes =
        shiftDurationMinutes(entry.startTime as string, entry.endTime as string) -
        entry.breakMinutes
      net += minutes
      night += nightMinutes(
        entry.startTime as string,
        entry.endTime as string,
        settings.nightStart,
        settings.nightEnd,
      )
      dailyNet.set(entry.workDate, (dailyNet.get(entry.workDate) ?? 0) + minutes)
    }

    // Por dia, a ausência aprovada prevalece sobre o lançamento da escala.
    const absenceDays = emptyAbsences()
    for (const date of dates) {
      const approved = absenceOn(absences, employee.id, date)
      const entryType = own.find(
        (entry) => entry.workDate === date && entry.entryType !== 'work',
      )?.entryType
      const type = approved?.absenceType ?? (entryType as OffDayType | undefined)
      if (type) absenceDays[type] += 1
    }

    const contract = Math.round(
      (employee.contractWeeklyMinutes * employedDays(employee, dates)) / 7,
    )
    return {
      employeeId: employee.id,
      name: employee.name,
      department: employee.department,
      workDays: dailyNet.size,
      netMinutes: net,
      contractMinutes: contract,
      balanceMinutes: net - contract,
      nightMinutes: night,
      sundaysWorked: [...dailyNet.keys()].filter((date) => parseIsoDate(date)?.getDay() === 0)
        .length,
      overtimeDays: [...dailyNet.values()].filter(
        (minutes) => minutes > settings.standardDailyMinutes,
      ).length,
      absenceDays,
      warnings: warnings.filter(
        (warning) => warning.employeeId === employee.id && warning.severity === 'warning',
      ).length,
    }
  })

  const totals = rows.reduce(
    (sum, row) => {
      for (const type of ABSENCE_COLUMNS) sum.absenceDays[type] += row.absenceDays[type]
      return {
        ...sum,
        workDays: sum.workDays + row.workDays,
        netMinutes: sum.netMinutes + row.netMinutes,
        contractMinutes: sum.contractMinutes + row.contractMinutes,
        balanceMinutes: sum.balanceMinutes + row.balanceMinutes,
        nightMinutes: sum.nightMinutes + row.nightMinutes,
        sundaysWorked: sum.sundaysWorked + row.sundaysWorked,
        overtimeDays: sum.overtimeDays + row.overtimeDays,
        warnings: sum.warnings + row.warnings,
      }
    },
    {
      workDays: 0,
      netMinutes: 0,
      contractMinutes: 0,
      balanceMinutes: 0,
      nightMinutes: 0,
      sundaysWorked: 0,
      overtimeDays: 0,
      absenceDays: emptyAbsences(),
      warnings: 0,
    },
  )

  return { rows, totals, warnings, fullWeeks: weeks.length }
}
