/**
 * Máscaras de digitação independentes do idioma do navegador
 * (inputs nativos de data/hora variam entre dispositivos).
 */

function digits(value: string, max: number): string {
  return value.replace(/\D/g, '').slice(0, max)
}

/** "01122026" → "01/12/2026" (progressivo). */
export function maskDate(value: string): string {
  const d = digits(value, 8)
  if (d.length <= 2) return d
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
}

/** "2230" → "22:30" (progressivo). */
export function maskTime(value: string): string {
  const d = digits(value, 4)
  if (d.length <= 2) return d
  return `${d.slice(0, 2)}:${d.slice(2)}`
}

/** "HH:MM" (horas ilimitadas, ex.: "44:00") → minutos. Retorna null se inválido. */
export function parseDuration(value: string): number | null {
  const match = /^(\d{1,3}):([0-5]\d)$/.exec(value.trim())
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

/** Minutos → "HH:MM" (ex.: 2640 → "44:00"). */
export function formatDurationInput(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}
