import {
  formatTime,
  isOvernight,
  isValidTime,
  nightMinutes,
  shiftDurationMinutes,
} from '@/utils/datetime'

export type ShiftMetrics = {
  grossMinutes: number
  netMinutes: number
  nightMinutes: number
  overnight: boolean
}

/**
 * Métricas de um turno para exibição. Retorna null se os horários forem
 * inválidos ou o intervalo não couber na jornada.
 */
export function computeShiftMetrics(
  start: string,
  end: string,
  breakMinutes: number,
  nightPeriod?: { start: string; end: string },
): ShiftMetrics | null {
  if (!isValidTime(start) || !isValidTime(end) || start === end) return null
  if (!Number.isFinite(breakMinutes) || breakMinutes < 0) return null
  const gross = shiftDurationMinutes(start, end)
  if (breakMinutes >= gross) return null
  return {
    grossMinutes: gross,
    netMinutes: gross - breakMinutes,
    nightMinutes: nightPeriod
      ? nightMinutes(start, end, formatTime(nightPeriod.start), formatTime(nightPeriod.end))
      : nightMinutes(start, end),
    overnight: isOvernight(start, end),
  }
}
