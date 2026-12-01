import { TZDate } from '@date-fns/tz'
import { format, isValid, parse } from 'date-fns'
import { ptBR } from 'date-fns/locale'

/**
 * Utilitários de data e hora.
 *
 * Convenções do sistema:
 * - Fuso horário: America/Sao_Paulo.
 * - Datas exibidas como DD/MM/AAAA; horários em 24h (HH:mm).
 * - Datas de calendário trafegam como 'YYYY-MM-DD' (tipo `date` do Postgres)
 *   e horários como 'HH:mm' ou 'HH:mm:ss' (tipo `time`).
 * - Uma jornada cujo término é menor ou igual ao início atravessa a
 *   meia-noite e termina no dia seguinte.
 */

export const APP_TIMEZONE = 'America/Sao_Paulo'
export const MINUTES_PER_DAY = 24 * 60

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const BR_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/

// ---------------------------------------------------------------------------
// Datas
// ---------------------------------------------------------------------------

/** Converte 'YYYY-MM-DD' em Date local (meia-noite), sem deslocamento de fuso. */
export function parseIsoDate(value: string): Date | null {
  const match = ISO_DATE_RE.exec(value)
  if (!match) return null
  const date = parse(value, 'yyyy-MM-dd', new Date())
  return isValid(date) && format(date, 'yyyy-MM-dd') === value ? date : null
}

/** Converte 'DD/MM/AAAA' em 'YYYY-MM-DD'. Retorna null se a data não existir. */
export function brDateToIso(value: string): string | null {
  const match = BR_DATE_RE.exec(value.trim())
  if (!match) return null
  const [, day, month, year] = match
  const iso = `${year}-${month}-${day}`
  return parseIsoDate(iso) ? iso : null
}

/**
 * Formata uma data como DD/MM/AAAA.
 * - String 'YYYY-MM-DD': tratada como data de calendário (sem fuso).
 * - Date ou timestamp ISO completo: convertido para America/Sao_Paulo.
 */
export function formatDate(value: Date | string): string {
  if (typeof value === 'string') {
    const calendarDate = parseIsoDate(value)
    if (calendarDate) return format(calendarDate, 'dd/MM/yyyy')
  }
  const date = toAppZone(value)
  return format(date, 'dd/MM/yyyy')
}

/** Formata um instante como DD/MM/AAAA HH:mm no fuso do sistema. */
export function formatDateTime(value: Date | string): string {
  return format(toAppZone(value), 'dd/MM/yyyy HH:mm')
}

/** Nome do dia da semana em português (ex.: "segunda-feira"). */
export function formatWeekday(value: string, style: 'long' | 'short' = 'long'): string {
  const date = parseIsoDate(value)
  if (!date) return ''
  const long = format(date, 'EEEE', { locale: ptBR })
  // Abreviação determinística: seg, ter, qua, qui, sex, sáb, dom.
  return style === 'long' ? long : long.slice(0, 3)
}

/** Primeira letra maiúscula (ex.: "terça-feira" → "Terça-feira"). */
export function capitalize(value: string): string {
  return value.charAt(0).toLocaleUpperCase('pt-BR') + value.slice(1)
}

/** Data atual ('YYYY-MM-DD') no fuso do sistema. */
export function todayInAppZone(now: Date = new Date()): string {
  return format(toAppZone(now), 'yyyy-MM-dd')
}

function toAppZone(value: Date | string): TZDate {
  const date = typeof value === 'string' ? new Date(value) : value
  if (!isValid(date)) {
    throw new RangeError(`Data inválida: ${String(value)}`)
  }
  return new TZDate(date.getTime(), APP_TIMEZONE)
}

// ---------------------------------------------------------------------------
// Horários e jornadas
// ---------------------------------------------------------------------------

export function isValidTime(value: string): boolean {
  return TIME_RE.test(value)
}

/** Minutos desde a meia-noite para 'HH:mm' ou 'HH:mm:ss'. */
export function timeToMinutes(value: string): number {
  const match = TIME_RE.exec(value)
  if (!match) throw new RangeError(`Horário inválido: ${value}`)
  return Number(match[1]) * 60 + Number(match[2])
}

/** Formata 'HH:mm:ss' (Postgres) como 'HH:mm'. */
export function formatTime(value: string): string {
  const minutes = timeToMinutes(value)
  return minutesToTime(minutes)
}

export function minutesToTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  const hours = Math.floor(normalized / 60)
  const minutes = normalized % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

/** Verdadeiro quando a jornada atravessa a meia-noite. */
export function isOvernight(start: string, end: string): boolean {
  return timeToMinutes(end) <= timeToMinutes(start)
}

/**
 * Duração bruta em minutos (espelha `private.shift_duration_minutes` no banco).
 * Ex.: 22:00 → 02:00 = 240.
 */
export function shiftDurationMinutes(start: string, end: string): number {
  const startMin = timeToMinutes(start)
  const endMin = timeToMinutes(end)
  return endMin > startMin ? endMin - startMin : endMin - startMin + MINUTES_PER_DAY
}

/** Duração líquida (descontado o intervalo). */
export function netWorkMinutes(start: string, end: string, breakMinutes = 0): number {
  if (breakMinutes < 0) throw new RangeError('Intervalo não pode ser negativo.')
  const gross = shiftDurationMinutes(start, end)
  if (breakMinutes >= gross) throw new RangeError('Intervalo deve ser menor que a jornada.')
  return gross - breakMinutes
}

/**
 * Minutos da jornada dentro do período noturno (padrão CLT: 22h às 5h).
 * Base para o cálculo de adicional noturno. Não aplica a hora reduzida.
 */
export function nightMinutes(
  start: string,
  end: string,
  nightStart = '22:00',
  nightEnd = '05:00',
): number {
  const shiftStart = timeToMinutes(start)
  const shiftEnd = shiftStart + shiftDurationMinutes(start, end)
  const nStart = timeToMinutes(nightStart)
  const nLength = shiftDurationMinutes(nightStart, nightEnd)

  // Janela noturna do dia anterior, do próprio dia e do dia seguinte.
  let total = 0
  for (const offset of [-MINUTES_PER_DAY, 0, MINUTES_PER_DAY]) {
    const windowStart = nStart + offset
    const windowEnd = windowStart + nLength
    total += Math.max(0, Math.min(shiftEnd, windowEnd) - Math.max(shiftStart, windowStart))
  }
  return total
}

/** Formata minutos como duração legível: 480 → "8h", 450 → "7h30", 45 → "45min". */
export function formatDuration(totalMinutes: number): string {
  const sign = totalMinutes < 0 ? '-' : ''
  const abs = Math.abs(Math.round(totalMinutes))
  const hours = Math.floor(abs / 60)
  const minutes = abs % 60
  if (hours === 0) return `${sign}${minutes}min`
  if (minutes === 0) return `${sign}${hours}h`
  return `${sign}${hours}h${String(minutes).padStart(2, '0')}`
}

/** Exibe o intervalo de horário de uma jornada: "22:00 – 02:00 (+1)". */
export function formatShiftRange(start: string, end: string): string {
  const suffix = isOvernight(start, end) ? ' (+1)' : ''
  return `${formatTime(start)} – ${formatTime(end)}${suffix}`
}
