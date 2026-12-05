import type { ScheduleEntryType } from '@/types/domain'
import { normalizeSearch } from '@/utils/text'

/**
 * Interpretação de células de planilha (xlsx/csv/Google Sheets).
 *
 * O leitor de .xlsx devolve datas e horas como `Date` em UTC (horas puras
 * vêm ancoradas em 30/12/1899), números ou textos — cada função aqui aceita
 * todas essas formas e trabalha apenas com componentes UTC, sem fuso.
 */

export type CellValue = string | number | boolean | Date | null

export type ShiftTemplateRef = {
  id: string
  name: string
  code: string | null
  startTime: string
  endTime: string
  breakMinutes: number
  isSpecial: boolean
}

export type ParsedWork = {
  kind: 'work'
  startTime: string
  endTime: string
  /** null = não informado na planilha. */
  breakMinutes: number | null
  shiftTemplateId: string | null
  isSpecial: boolean
}

export type ParsedOther = { kind: Exclude<ScheduleEntryType, 'work'> }

export type ParsedEntry = ParsedWork | ParsedOther

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

const pad = (value: number) => String(value).padStart(2, '0')

export function cellText(value: CellValue): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString()
  return String(value).trim()
}

export function isBlank(value: CellValue): boolean {
  return value === null || value === undefined || (typeof value === 'string' && !value.trim())
}

/** Texto para comparação: sem acentos, minúsculo, espaços simples. */
export function normalizeText(value: string): string {
  return normalizeSearch(value).replace(/\s+/g, ' ')
}

// ---------------------------------------------------------------------------
// Datas
// ---------------------------------------------------------------------------

function validIso(year: number, month: number, day: number): string | null {
  if (year < 1950 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return `${year}-${pad(month)}-${pad(day)}`
}

function isoFromUtcDate(date: Date): string | null {
  return validIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
}

/** Número de série de data do Excel/Sheets (dias desde 30/12/1899). */
function isoFromSerial(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 18_000 || serial > 120_000) return null
  const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86_400_000)
  return isoFromUtcDate(date)
}

const DATE_TEXT_RE = /(\d{1,4})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?/

export type DateParse = { iso: string; hadYear: boolean }

/**
 * Lê uma data em: Date, número de série, 'DD/MM/AAAA', 'DD/MM/AA',
 * 'AAAA-MM-DD', 'DD/MM' (usa `referenceYear`) ou textos como "Seg 01/02".
 */
export function parseDateValue(value: CellValue, referenceYear: number): DateParse | null {
  if (value instanceof Date) {
    if (value.getUTCFullYear() < 1901) return null // hora pura
    const iso = isoFromUtcDate(value)
    return iso ? { iso, hadYear: true } : null
  }
  if (typeof value === 'number') {
    const iso = isoFromSerial(value)
    return iso ? { iso, hadYear: true } : null
  }
  if (typeof value !== 'string') return null

  const text = value.trim()
  if (!text || text.length > 40) return null
  // Horários como "18:00" ou "18.00" não são datas.
  if (/^\d{1,2}[:h]\d{2}/.test(text)) return null

  const match = DATE_TEXT_RE.exec(text)
  if (!match) return null
  const [, a, b, c] = match
  const first = Number(a)
  const second = Number(b)

  if (a!.length === 4) {
    // AAAA-MM-DD
    if (!c) return null
    const iso = validIso(first, second, Number(c))
    return iso ? { iso, hadYear: true } : null
  }
  if (c) {
    const year = c.length === 2 ? 2000 + Number(c) : Number(c)
    const iso = validIso(year, second, first)
    return iso ? { iso, hadYear: true } : null
  }
  // 'DD/MM' com separador '/' (evita confundir com "10-14", que é horário).
  if (!/^\D*\d{1,2}\/\d{1,2}\D*$/.test(text)) return null
  const iso = validIso(referenceYear, second, first)
  return iso ? { iso, hadYear: false } : null
}

// ---------------------------------------------------------------------------
// Horários e durações
// ---------------------------------------------------------------------------

function fromMinutes(total: number): string | null {
  if (!Number.isInteger(total) || total < 0 || total >= 24 * 60) return null
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}

const TIME_TEXT_RE = /^(\d{1,2})(?:\s*[:h.]\s*(\d{2}))?\s*(?:h|hs|hrs)?$/

/** Lê um horário em: Date (hora pura), fração de dia, "18:00", "18h", "18h30", "7". */
export function parseTimeValue(value: CellValue): string | null {
  if (value instanceof Date) {
    return fromMinutes(
      value.getUTCHours() * 60 + value.getUTCMinutes() + Math.round(value.getUTCSeconds() / 60),
    )
  }
  if (typeof value === 'number') {
    if (value < 0 || value >= 1) return null
    const minutes = Math.round(value * 24 * 60)
    return fromMinutes(minutes === 24 * 60 ? 0 : minutes)
  }
  if (typeof value !== 'string') return null
  const match = TIME_TEXT_RE.exec(normalizeText(value))
  if (!match) return null
  const hours = Number(match[1])
  const minutes = match[2] ? Number(match[2]) : 0
  if (hours === 24 && minutes === 0) return '00:00'
  if (hours > 23 || minutes > 59) return null
  return fromMinutes(hours * 60 + minutes)
}

/**
 * Lê uma duração (intervalo) em minutos: 60, "60", "60 min", "1h", "1h30",
 * "1:00", "1,5h", Date/fração de dia (célula formatada como hora).
 */
export function parseDurationMinutes(value: CellValue): number | null {
  if (value === null || value === undefined) return null
  if (value instanceof Date) {
    if (value.getUTCFullYear() >= 1901) return null
    return value.getUTCHours() * 60 + value.getUTCMinutes()
  }
  if (typeof value === 'number') {
    if (value < 0) return null
    // Frações de dia (< 1) vêm de células formatadas como hora.
    return value < 1 && value > 0 ? Math.round(value * 24 * 60) : Math.round(value)
  }
  if (typeof value !== 'string') return null
  const text = normalizeText(value).replace(/\s+/g, '')
  if (!text) return null

  let match = /^(\d+)(?:min|m|minutos?)?$/.exec(text)
  if (match) return Number(match[1])
  match = /^(\d+)(?:[.,](\d+))?(?:h|hs|hrs|horas?)$/.exec(text)
  if (match) return Math.round(Number(`${match[1]}.${match[2] ?? 0}`) * 60)
  match = /^(\d{1,2})(?:h|:)(\d{2})(?:min|m)?$/.exec(text)
  if (match) return Number(match[1]) * 60 + Number(match[2])
  return null
}

// ---------------------------------------------------------------------------
// Tipos de lançamento
// ---------------------------------------------------------------------------

const TYPE_WORDS: Array<[Exclude<ScheduleEntryType, 'work'>, string[]]> = [
  ['day_off', ['folga', 'f', 'fg', 'fol', 'dsr', 'descanso', 'off']],
  ['bonus_day_off', ['day off', 'dayoff', 'day-off', 'do', 'folga extra', 'folga premio']],
  ['vacation', ['ferias', 'fe', 'fer']],
  [
    'medical_leave',
    ['atestado', 'at', 'atestado medico', 'licenca', 'licenca medica', 'afastamento'],
  ],
  ['absence', ['falta', 'fa', 'ausencia']],
  ['time_bank', ['banco de horas', 'banco', 'bh', 'compensacao', 'folga bh', 'folga banco']],
]

const WORK_WORDS = ['trabalho', 'trabalha', 't', 'turno', 'work']

const TYPE_LOOKUP = new Map<string, Exclude<ScheduleEntryType, 'work'>>(
  TYPE_WORDS.flatMap(([type, words]) => words.map((word) => [word, type] as const)),
)

/** Tipo a partir de uma palavra ("Folga", "BH", "Trabalho"…). */
export function parseEntryType(value: string): ScheduleEntryType | null {
  const text = normalizeText(value).replace(/[.:;]+$/, '')
  if (!text) return null
  if (WORK_WORDS.includes(text)) return 'work'
  return TYPE_LOOKUP.get(text) ?? null
}

// ---------------------------------------------------------------------------
// Conteúdo de uma célula de escala
// ---------------------------------------------------------------------------

const TIME_PART = String.raw`(\d{1,2})(?:\s*[:h.]\s*(\d{2}))?\s*(?:h|hs|hrs)?`
const RANGE_RE = new RegExp(String.raw`^${TIME_PART}\s*(?:-|–|—|a|as|ate|x|>)\s*${TIME_PART}`, 'i')

function timeFromParts(hours: string | undefined, minutes: string | undefined): string | null {
  const h = Number(hours)
  const m = minutes ? Number(minutes) : 0
  if (h === 24 && m === 0) return '00:00'
  if (!Number.isInteger(h) || h > 23 || m > 59) return null
  return fromMinutes(h * 60 + m)
}

/** Intervalo citado após o horário: "(1h)", "int 60", "intervalo 30min", "- 1h30". */
function parseTrailingBreak(rest: string): ParseResult<number | null> {
  const text = rest
    .replace(/\*/g, '')
    .replace(/\bespecial\b/g, '')
    .replace(/[()[\]]/g, ' ')
    .replace(/\b(?:int|intervalo|pausa|almoco|jantar)\b\.?:?/g, ' ')
    .replace(/^[\s,;+-]+|[\s,;+-]+$/g, '')
    .trim()
  if (!text) return { ok: true, value: null }
  const minutes = parseDurationMinutes(text)
  if (minutes === null) return { ok: false, error: `trecho não reconhecido "${rest.trim()}"` }
  return { ok: true, value: minutes }
}

function parseSingle(raw: string, templates: ShiftTemplateRef[]): ParseResult<ParsedEntry> {
  const text = normalizeText(raw)
  const type = parseEntryType(text)
  if (type && type !== 'work') return { ok: true, value: { kind: type } }

  const special = /\*|\bespecial\b/.test(text)
  const plain = text
    .replace(/\*/g, '')
    .replace(/\bespecial\b/g, '')
    .trim()

  const template = templates.find(
    (item) =>
      normalizeText(item.name) === plain ||
      (item.code !== null && normalizeText(item.code) === plain),
  )
  if (template) {
    return {
      ok: true,
      value: {
        kind: 'work',
        startTime: template.startTime.slice(0, 5),
        endTime: template.endTime.slice(0, 5),
        breakMinutes: template.breakMinutes,
        shiftTemplateId: template.id,
        isSpecial: template.isSpecial || special,
      },
    }
  }

  const range = RANGE_RE.exec(plain)
  if (!range) return { ok: false, error: `conteúdo não reconhecido "${raw.trim()}"` }
  const startTime = timeFromParts(range[1], range[2])
  const endTime = timeFromParts(range[3], range[4])
  if (!startTime || !endTime) return { ok: false, error: `horário inválido "${raw.trim()}"` }
  if (startTime === endTime) return { ok: false, error: 'entrada e saída iguais' }

  const breakResult = parseTrailingBreak(plain.slice(range[0].length))
  if (!breakResult.ok) return breakResult
  return {
    ok: true,
    value: {
      kind: 'work',
      startTime,
      endTime,
      breakMinutes: breakResult.value,
      shiftTemplateId: null,
      isSpecial: special,
    },
  }
}

/**
 * Interpreta o texto de uma célula de escala. Exemplos aceitos:
 * "18:00-02:00", "18h às 2h (1h)", "18-02 int 60", "Noite" (nome/código de
 * turno), "Folga", "F", "Férias", "Atestado", "Falta", "BH", "10-14 / 18-22"
 * (jornada dividida: vários turnos separados por "/", ";", "+", " e " ou
 * quebra de linha), "*" ou "especial" marcam horário especial.
 */
export function parseEntryText(
  raw: string,
  templates: ShiftTemplateRef[],
): ParseResult<ParsedEntry[]> {
  const text = raw.trim()
  if (!text) return { ok: true, value: [] }
  if (text.length > 200) return { ok: false, error: 'conteúdo longo demais' }

  // Separadores de turnos: quebra de linha, ";", "+", " e " ou " / " com espaços.
  const parts = text
    .split(/\r?\n|;|\+|\s+e\s+|\s+\/\s+/i)
    .map((part) => part.trim())
    .filter(Boolean)

  const entries: ParsedEntry[] = []
  for (const part of parts) {
    const result = parseSingle(part, templates)
    if (!result.ok) return result
    entries.push(result.value)
  }
  if (entries.length > 1 && entries.some((entry) => entry.kind !== 'work')) {
    return { ok: false, error: 'não misture trabalho e folga/ausência no mesmo dia' }
  }
  return { ok: true, value: entries }
}
