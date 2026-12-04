import type { ParsedEntry, ParsedWork } from '@/features/schedule-import/cells'
import { MAX_IMPORT_ROWS, type RawImportRow } from '@/features/schedule-import/layouts'
import {
  IGNORE,
  type MappingValue,
  type MatchEmployee,
  personKey,
} from '@/features/schedule-import/matching'
import type { ImportMode, ImportPayloadItem } from '@/services/schedule-import.service'
import { formatDate, shiftDurationMinutes, timeToMinutes } from '@/utils/datetime'
import {
  evaluateSchedule,
  type RuleEntry,
  type RuleSettings,
  type WarningCode,
} from '@/utils/schedule-rules'
import { addDaysIso, datesBetween, diffDaysIso } from '@/utils/week'

/**
 * Pré-visualização da importação: cruza as linhas lidas da planilha com a
 * associação de funcionários e com a escala já gravada, sem gravar nada.
 * A mesma validação é refeita pelo banco na gravação (defesa em profundidade).
 */

export type PreviewStatus = 'ok' | 'warning' | 'error' | 'skipped'

export type PreviewRow = {
  ref: string
  order: number
  sheetName: string
  employeeId: string | null
  employeeName: string | null
  date: string | null
  entries: ParsedEntry[]
  notes: string | null
  status: PreviewStatus
  messages: string[]
  /** Lançamentos existentes que serão substituídos (modo substituir). */
  replaces: number
}

export type PreviewSummary = Record<PreviewStatus, number>

export type Preview = {
  rows: PreviewRow[]
  summary: PreviewSummary
  /** Lançamentos a gravar (linhas ok/aviso). */
  payload: ImportPayloadItem[]
  range: { from: string; to: string } | null
  /** Problema que impede a importação inteira (ex.: limite de lançamentos). */
  blocking: string | null
}

export type PreviewInput = {
  rows: RawImportRow[]
  mapping: Record<string, MappingValue | undefined>
  employees: MatchEmployee[]
  /** Rascunho existente no intervalo importado (± 1 dia). */
  existing: RuleEntry[]
  mode: ImportMode
  settings: RuleSettings | null
}

/** Códigos avaliados por dia; os semanais aparecem na tela de Escalas após importar. */
const DAILY_CODES = new Set<WarningCode>([
  'rest_between_shifts',
  'daily_limit',
  'missing_break',
  'long_split_break',
])

type Interval = { start: number; end: number; label: string }

function workInterval(base: string, date: string, entry: { startTime: string; endTime: string }) {
  const start = diffDaysIso(base, date) * 1440 + timeToMinutes(entry.startTime)
  return { start, end: start + shiftDurationMinutes(entry.startTime, entry.endTime) }
}

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) =>
  a.start < b.end && b.start < a.end

function resolveBreak(entry: ParsedEntry): ParsedEntry {
  return entry.kind === 'work' ? { ...entry, breakMinutes: entry.breakMinutes ?? 0 } : entry
}

export function buildPreview(input: PreviewInput): Preview {
  const employeesById = new Map(input.employees.map((employee) => [employee.id, employee]))
  const dates = input.rows.map((row) => row.date).filter((date): date is string => Boolean(date))
  const sorted = [...new Set(dates)].sort()
  const range = sorted.length
    ? { from: sorted[0] as string, to: sorted[sorted.length - 1] as string }
    : null
  const base = range ? addDaysIso(range.from, -1) : '2000-01-01'

  const existingByCell = new Map<string, RuleEntry[]>()
  for (const entry of input.existing) {
    const key = `${entry.employeeId}|${entry.workDate}`
    existingByCell.set(key, [...(existingByCell.get(key) ?? []), entry])
  }

  // 1. Status individual de cada linha.
  const rows: PreviewRow[] = input.rows.map((raw) => {
    const mapped = input.mapping[personKey(raw.employeeName, raw.employeeCode)]
    const employee = mapped && mapped !== IGNORE ? (employeesById.get(mapped) ?? null) : null
    const row: PreviewRow = {
      ref: raw.ref,
      order: raw.order,
      sheetName: raw.employeeName || raw.employeeCode || '—',
      employeeId: employee?.id ?? null,
      employeeName: employee?.fullName ?? null,
      date: raw.date,
      entries: raw.entries.map(resolveBreak),
      notes: raw.notes,
      status: 'ok',
      messages: [],
      replaces: 0,
    }

    if (raw.error) return { ...row, status: 'error', messages: [capitalizeFirst(raw.error)] }
    if (mapped === IGNORE) {
      return { ...row, status: 'skipped', messages: ['Funcionário ignorado nesta importação.'] }
    }
    if (!employee) {
      return {
        ...row,
        status: 'error',
        messages: ['Funcionário não identificado. Associe-o acima.'],
      }
    }
    if (
      raw.date &&
      employee.status === 'terminated' &&
      (!employee.terminationDate || employee.terminationDate < raw.date)
    ) {
      return {
        ...row,
        status: 'error',
        messages: [
          `Funcionário desligado${employee.terminationDate ? ` em ${formatDate(employee.terminationDate)}` : ''}.`,
        ],
      }
    }
    if (row.entries.length === 0) {
      return { ...row, status: 'skipped', messages: ['Célula vazia.'] }
    }

    const existing = existingByCell.get(`${employee.id}|${raw.date}`) ?? []
    if (existing.length > 0) {
      if (input.mode === 'fill') {
        return { ...row, status: 'skipped', messages: ['Dia já lançado na escala — mantido.'] }
      }
      row.replaces = existing.length
    }
    return row
  })

  // 2. Conflitos entre linhas da planilha e com a escala mantida.
  const byEmployee = new Map<string, PreviewRow[]>()
  for (const row of rows) {
    if (row.status !== 'ok' || !row.employeeId) continue
    byEmployee.set(row.employeeId, [...(byEmployee.get(row.employeeId) ?? []), row])
  }

  for (const [employeeId, list] of byEmployee) {
    const importedDates = new Set(list.map((row) => row.date))
    // Lançamentos existentes que permanecem após a gravação.
    const kept: Interval[] = input.existing
      .filter(
        (entry) =>
          entry.employeeId === employeeId &&
          entry.entryType === 'work' &&
          entry.startTime &&
          entry.endTime &&
          !(input.mode === 'replace' && importedDates.has(entry.workDate)),
      )
      .map((entry) => ({
        ...workInterval(base, entry.workDate, {
          startTime: entry.startTime as string,
          endTime: entry.endTime as string,
        }),
        label: `um lançamento existente em ${formatDate(entry.workDate)}`,
      }))

    const accepted: Interval[] = []
    const kindByDate = new Map<string, { work: boolean; ref: string }>()

    for (const row of [...list].sort((a, b) => a.order - b.order)) {
      const date = row.date as string
      const isWork = row.entries[0]?.kind === 'work'
      const previous = kindByDate.get(date)
      if (previous && (!previous.work || !isWork)) {
        row.status = 'error'
        row.messages.push(
          isWork === previous.work
            ? `Dia repetido na planilha (também em ${previous.ref}).`
            : `Trabalho e folga/ausência no mesmo dia (também em ${previous.ref}).`,
        )
        continue
      }

      const intervals = row.entries
        .filter((entry): entry is ParsedWork => entry.kind === 'work')
        .map((entry) => workInterval(base, date, entry))
      const selfOverlap = intervals.some((interval, index) =>
        intervals.slice(index + 1).some((other) => overlaps(interval, other)),
      )
      const conflict = selfOverlap
        ? 'outro turno da mesma célula'
        : [...accepted, ...kept].find((other) => intervals.some((own) => overlaps(own, other)))
            ?.label
      if (conflict) {
        row.status = 'error'
        row.messages.push(`Turno sobrepõe ${conflict}.`)
        continue
      }

      kindByDate.set(date, { work: isWork, ref: row.ref })
      accepted.push(
        ...intervals.map((interval) => ({ ...interval, label: `o turno da ${row.ref}` })),
      )
    }
  }

  // 3. Avisos da CLT (diários) sobre a escala resultante.
  if (input.settings && range) {
    const valid = rows.filter((row) => row.status === 'ok' && row.employeeId)
    const touched = new Set(valid.map((row) => row.employeeId as string))
    const replacedCells = new Set(
      input.mode === 'replace' ? valid.map((row) => `${row.employeeId}|${row.date}`) : [],
    )
    const ruleEntries: RuleEntry[] = [
      ...input.existing.filter(
        (entry) =>
          touched.has(entry.employeeId) &&
          !replacedCells.has(`${entry.employeeId}|${entry.workDate}`),
      ),
      ...valid.flatMap((row) =>
        row.entries.map((entry, index) => ({
          id: `import-${row.order}-${index}`,
          employeeId: row.employeeId as string,
          workDate: row.date as string,
          entryType: entry.kind,
          startTime: entry.kind === 'work' ? entry.startTime : null,
          endTime: entry.kind === 'work' ? entry.endTime : null,
          breakMinutes: entry.kind === 'work' ? (entry.breakMinutes ?? 0) : 0,
        })),
      ),
    ]
    const ruleEmployees = [...touched].map((id) => ({
      id,
      contractWeeklyMinutes: employeesById.get(id)?.contractWeeklyMinutes ?? 2640,
    }))
    const warnings = evaluateSchedule(
      ruleEntries,
      ruleEmployees,
      datesBetween(range.from, range.to),
      input.settings,
    ).filter((warning) => DAILY_CODES.has(warning.code) && warning.date)

    for (const warning of warnings) {
      const target = valid.find(
        (row) => row.employeeId === warning.employeeId && row.date === warning.date,
      )
      if (!target) continue
      target.status = 'warning'
      if (!target.messages.includes(warning.message)) target.messages.push(warning.message)
    }
  }

  // 4. Lançamentos a gravar.
  const payload: ImportPayloadItem[] = rows
    .filter((row) => row.status === 'ok' || row.status === 'warning')
    .flatMap((row) =>
      row.entries.map((entry) => ({
        row: row.ref,
        employee_id: row.employeeId as string,
        work_date: row.date as string,
        entry_type: entry.kind,
        shift_template_id: entry.kind === 'work' ? entry.shiftTemplateId : null,
        start_time: entry.kind === 'work' ? entry.startTime : null,
        end_time: entry.kind === 'work' ? entry.endTime : null,
        break_minutes: entry.kind === 'work' ? (entry.breakMinutes ?? 0) : 0,
        is_special: entry.kind === 'work' ? entry.isSpecial : false,
        notes: row.notes,
      })),
    )

  const summary: PreviewSummary = { ok: 0, warning: 0, error: 0, skipped: 0 }
  for (const row of rows) summary[row.status] += 1

  return {
    rows,
    summary,
    payload,
    range,
    blocking:
      payload.length > MAX_IMPORT_ROWS
        ? `São ${payload.length} lançamentos; importe no máximo ${MAX_IMPORT_ROWS} por vez.`
        : null,
  }
}

function capitalizeFirst(text: string): string {
  const value = text.charAt(0).toUpperCase() + text.slice(1)
  return /[.!?]$/.test(value) ? value : `${value}.`
}
