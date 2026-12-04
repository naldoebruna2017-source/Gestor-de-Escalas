import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  endOfMonth,
  format,
  startOfMonth,
} from 'date-fns'

import { formatDate, parseIsoDate } from '@/utils/datetime'

/**
 * Operações sobre datas de calendário ('YYYY-MM-DD'), sem fuso horário.
 * Uma semana de escala começa no dia configurado em business_settings
 * (0 = domingo … 6 = sábado).
 */

function toDate(iso: string): Date {
  const date = parseIsoDate(iso)
  if (!date) throw new RangeError(`Data inválida: ${iso}`)
  return date
}

export function addDaysIso(iso: string, days: number): string {
  return format(addDays(toDate(iso), days), 'yyyy-MM-dd')
}

/** Diferença em dias de calendário (b − a). */
export function diffDaysIso(a: string, b: string): number {
  return differenceInCalendarDays(toDate(b), toDate(a))
}

/** Início da semana que contém a data. */
export function weekStartFor(iso: string, weekStartsOn: number): string {
  const day = toDate(iso).getDay()
  const back = (day - weekStartsOn + 7) % 7
  return addDaysIso(iso, -back)
}

/** As 7 datas da semana iniciada em `startIso`. */
export function weekDates(startIso: string, length = 7): string[] {
  return Array.from({ length }, (_, index) => addDaysIso(startIso, index))
}

export function datesBetween(startIso: string, endIso: string): string[] {
  return weekDates(startIso, diffDaysIso(startIso, endIso) + 1)
}

export function formatWeekRange(startIso: string, endIso: string): string {
  return `${formatDate(startIso)} – ${formatDate(endIso)}`
}

/** "DD/MM" curto, para cabeçalhos de grade. */
export function formatDayMonth(iso: string): string {
  return format(toDate(iso), 'dd/MM')
}

/** Primeiro e último dia do mês da data, deslocado em `offset` meses. */
export function monthBounds(iso: string, offset = 0): { from: string; to: string } {
  const base = addMonths(toDate(iso), offset)
  return {
    from: format(startOfMonth(base), 'yyyy-MM-dd'),
    to: format(endOfMonth(base), 'yyyy-MM-dd'),
  }
}
