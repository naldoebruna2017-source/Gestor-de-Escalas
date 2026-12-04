/**
 * Verificações da escala conforme a CLT. Funções puras, sem rede nem React.
 *
 * Conceitos:
 * - Lançamentos de trabalho do mesmo funcionário na mesma data formam uma
 *   JORNADA (jornadas fracionadas). O tempo entre as partes conta como
 *   intervalo intrajornada.
 * - O descanso INTERJORNADA é medido entre o fim de uma jornada e o início
 *   da seguinte (art. 66), inclusive entre a semana anterior e a atual.
 * - O fuso America/Sao_Paulo não adota horário de verão desde 2019; a linha do
 *   tempo é calculada em minutos de calendário.
 *
 * Todos os resultados são AVISOS: a decisão final é da gestão.
 */
import type { AbsenceType, ScheduleEntryType } from '@/types/domain'
import {
  formatDate,
  formatDuration,
  nightMinutes,
  shiftDurationMinutes,
  timeToMinutes,
} from '@/utils/datetime'
import { ENTRY_TYPE_META } from '@/utils/schedule'
import { diffDaysIso } from '@/utils/week'

export type RuleEntry = {
  id: string
  employeeId: string
  workDate: string
  entryType: ScheduleEntryType
  startTime: string | null
  endTime: string | null
  breakMinutes: number
}

export type RuleSettings = {
  maxDailyMinutes: number
  minRestMinutes: number
  breakRequiredAfterMinutes: number
  minBreakMinutes: number
  nightStart?: string
  nightEnd?: string
}

export type RuleEmployee = { id: string; contractWeeklyMinutes: number }

export type WarningCode =
  | 'rest_between_shifts'
  | 'daily_limit'
  | 'missing_break'
  | 'long_split_break'
  | 'weekly_contract'
  | 'no_weekly_rest'
  | 'absence_conflict'

export type ScheduleWarning = {
  code: WarningCode
  severity: 'warning' | 'info'
  employeeId: string
  /** Data da jornada a que o aviso se refere (ausente em avisos semanais). */
  date?: string
  message: string
}

/** CLT art. 71 §1º: jornadas acima de 4h (até 6h) exigem 15 minutos de intervalo. */
export const SHORT_SHIFT_THRESHOLD = 240
export const SHORT_SHIFT_BREAK = 15
/** CLT art. 71: intervalo intrajornada máximo de 2h (salvo acordo escrito). */
export const MAX_SPLIT_BREAK = 120

type Interval = { start: number; end: number; breakMinutes: number }

export type Journey = {
  employeeId: string
  date: string
  start: number
  end: number
  netMinutes: number
  breakTaken: number
  longestGap: number
  parts: number
}

function isWork(entry: RuleEntry): entry is RuleEntry & { startTime: string; endTime: string } {
  return entry.entryType === 'work' && entry.startTime !== null && entry.endTime !== null
}

/** Agrupa os lançamentos de trabalho em jornadas, em uma linha do tempo absoluta (minutos). */
export function buildJourneys(entries: RuleEntry[], referenceDate: string): Journey[] {
  const groups = new Map<string, Interval[]>()

  for (const entry of entries) {
    if (!isWork(entry)) continue
    const dayOffset = diffDaysIso(referenceDate, entry.workDate) * 1440
    const start = dayOffset + timeToMinutes(entry.startTime)
    const end = start + shiftDurationMinutes(entry.startTime, entry.endTime)
    const key = `${entry.employeeId}|${entry.workDate}`
    const list = groups.get(key) ?? []
    list.push({ start, end, breakMinutes: entry.breakMinutes })
    groups.set(key, list)
  }

  const journeys: Journey[] = []
  for (const [key, intervals] of groups) {
    const [employeeId, date] = key.split('|') as [string, string]
    intervals.sort((a, b) => a.start - b.start)
    let net = 0
    let breakTaken = 0
    let longestGap = 0
    intervals.forEach((interval, index) => {
      net += interval.end - interval.start - interval.breakMinutes
      breakTaken += interval.breakMinutes
      const previous = intervals[index - 1]
      if (previous) {
        const gap = Math.max(0, interval.start - previous.end)
        breakTaken += gap
        longestGap = Math.max(longestGap, gap)
      }
    })
    journeys.push({
      employeeId,
      date,
      start: intervals[0]!.start,
      end: intervals[intervals.length - 1]!.end,
      netMinutes: net,
      breakTaken,
      longestGap,
      parts: intervals.length,
    })
  }

  return journeys.sort((a, b) => a.start - b.start)
}

/**
 * Avalia a escala de um período.
 * @param entries lançamentos do período e, opcionalmente, do(s) dia(s) anterior(es) — usados
 *                apenas como contexto para o descanso entre jornadas.
 * @param periodDates datas do período avaliado (avisos só são emitidos para elas).
 */
export function evaluateSchedule(
  entries: RuleEntry[],
  employees: RuleEmployee[],
  periodDates: string[],
  settings: RuleSettings,
): ScheduleWarning[] {
  if (periodDates.length === 0) return []
  const reference = periodDates[0] as string
  const inPeriod = new Set(periodDates)
  const warnings: ScheduleWarning[] = []
  const journeys = buildJourneys(entries, reference)

  const byEmployee = new Map<string, Journey[]>()
  for (const journey of journeys) {
    const list = byEmployee.get(journey.employeeId) ?? []
    list.push(journey)
    byEmployee.set(journey.employeeId, list)
  }

  for (const [employeeId, list] of byEmployee) {
    list.forEach((journey, index) => {
      const inside = inPeriod.has(journey.date)

      if (inside) {
        const label = formatDate(journey.date)

        if (journey.netMinutes > settings.maxDailyMinutes) {
          warnings.push({
            code: 'daily_limit',
            severity: 'warning',
            employeeId,
            date: journey.date,
            message: `Jornada de ${formatDuration(journey.netMinutes)} em ${label} excede o limite diário de ${formatDuration(settings.maxDailyMinutes)}.`,
          })
        }

        const requiredBreak =
          journey.netMinutes > settings.breakRequiredAfterMinutes
            ? settings.minBreakMinutes
            : journey.netMinutes > SHORT_SHIFT_THRESHOLD
              ? SHORT_SHIFT_BREAK
              : 0
        if (journey.breakTaken < requiredBreak) {
          warnings.push({
            code: 'missing_break',
            severity: 'warning',
            employeeId,
            date: journey.date,
            message: `Intervalo de ${formatDuration(journey.breakTaken)} em ${label}; o mínimo para esta jornada é ${formatDuration(requiredBreak)} (art. 71).`,
          })
        }

        if (journey.longestGap > MAX_SPLIT_BREAK) {
          warnings.push({
            code: 'long_split_break',
            severity: 'info',
            employeeId,
            date: journey.date,
            message: `Intervalo de ${formatDuration(journey.longestGap)} entre os períodos de ${label} excede 2h (art. 71) — exige acordo escrito.`,
          })
        }
      }

      const next = list[index + 1]
      if (next && (inside || inPeriod.has(next.date))) {
        const rest = next.start - journey.end
        if (rest >= 0 && rest < settings.minRestMinutes) {
          warnings.push({
            code: 'rest_between_shifts',
            severity: 'warning',
            employeeId,
            date: next.date,
            message: `Descanso de ${formatDuration(rest)} entre as jornadas de ${formatDate(journey.date)} e ${formatDate(next.date)}; o mínimo é ${formatDuration(settings.minRestMinutes)} (art. 66).`,
          })
        }
      }
    })

    const periodJourneys = list.filter((journey) => inPeriod.has(journey.date))
    const weeklyNet = periodJourneys.reduce((sum, journey) => sum + journey.netMinutes, 0)
    const contract = employees.find((employee) => employee.id === employeeId)?.contractWeeklyMinutes
    if (contract !== undefined && periodDates.length === 7 && weeklyNet > contract) {
      warnings.push({
        code: 'weekly_contract',
        severity: 'warning',
        employeeId,
        message: `Carga de ${formatDuration(weeklyNet)} na semana excede o contrato de ${formatDuration(contract)} (+${formatDuration(weeklyNet - contract)}).`,
      })
    }

    if (
      periodDates.length >= 7 &&
      new Set(periodJourneys.map((journey) => journey.date)).size >= 7
    ) {
      warnings.push({
        code: 'no_weekly_rest',
        severity: 'warning',
        employeeId,
        message: 'Trabalho em todos os dias da semana, sem descanso semanal remunerado (art. 67).',
      })
    }
  }

  return warnings.sort(
    (a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.code.localeCompare(b.code),
  )
}

export type EmployeeWeekSummary = {
  netMinutes: number
  nightMinutes: number
  workDays: number
}

/** Totais semanais por funcionário (somente datas do período). */
export function summarizeWeek(
  entries: RuleEntry[],
  periodDates: string[],
  night?: { start: string; end: string },
): Map<string, EmployeeWeekSummary> {
  const inPeriod = new Set(periodDates)
  const summary = new Map<string, EmployeeWeekSummary>()
  const workDays = new Map<string, Set<string>>()

  for (const entry of entries) {
    if (!isWork(entry) || !inPeriod.has(entry.workDate)) continue
    const current = summary.get(entry.employeeId) ?? { netMinutes: 0, nightMinutes: 0, workDays: 0 }
    current.netMinutes += shiftDurationMinutes(entry.startTime, entry.endTime) - entry.breakMinutes
    current.nightMinutes += night
      ? nightMinutes(entry.startTime, entry.endTime, night.start, night.end)
      : nightMinutes(entry.startTime, entry.endTime)
    summary.set(entry.employeeId, current)
    const days = workDays.get(entry.employeeId) ?? new Set<string>()
    days.add(entry.workDate)
    workDays.set(entry.employeeId, days)
  }

  for (const [employeeId, days] of workDays) {
    const current = summary.get(employeeId)
    if (current) current.workDays = days.size
  }
  return summary
}

export type RuleAbsence = {
  employeeId: string
  absenceType: AbsenceType
  startDate: string
  endDate: string
}

/** Ausência aprovada que cobre a data, se houver. */
export function absenceOn(
  absences: RuleAbsence[],
  employeeId: string,
  date: string,
): RuleAbsence | undefined {
  return absences.find(
    (absence) =>
      absence.employeeId === employeeId && absence.startDate <= date && absence.endDate >= date,
  )
}

/**
 * Trabalho lançado em dia coberto por ausência APROVADA (férias, atestado…).
 * Um aviso por funcionário/dia.
 */
export function evaluateAbsenceConflicts(
  entries: RuleEntry[],
  absences: RuleAbsence[],
  periodDates: string[],
): ScheduleWarning[] {
  const inPeriod = new Set(periodDates)
  const seen = new Set<string>()
  const warnings: ScheduleWarning[] = []
  for (const entry of entries) {
    if (entry.entryType !== 'work' || !inPeriod.has(entry.workDate)) continue
    const key = `${entry.employeeId}|${entry.workDate}`
    if (seen.has(key)) continue
    const absence = absenceOn(absences, entry.employeeId, entry.workDate)
    if (!absence) continue
    seen.add(key)
    const range =
      absence.startDate === absence.endDate
        ? formatDate(absence.startDate)
        : `${formatDate(absence.startDate)} a ${formatDate(absence.endDate)}`
    warnings.push({
      code: 'absence_conflict',
      severity: 'warning',
      employeeId: entry.employeeId,
      date: entry.workDate,
      message: `Trabalho lançado em ${formatDate(entry.workDate)} durante ausência aprovada (${ENTRY_TYPE_META[absence.absenceType].label}, ${range}).`,
    })
  }
  return warnings
}
