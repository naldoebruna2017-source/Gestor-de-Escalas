import {
  type CellValue,
  cellText,
  isBlank,
  normalizeText,
  parseDateValue,
  parseDurationMinutes,
  parseEntryText,
  parseEntryType,
  parseTimeValue,
  type ParsedEntry,
  type ShiftTemplateRef,
} from '@/features/schedule-import/cells'

/**
 * Formatos de planilha aceitos na importação:
 *
 * LISTA (modelo padrão do sistema) — uma linha por funcionário e dia:
 *   Funcionário | Matrícula | Data | Tipo | Entrada | Saída | Intervalo | Especial | Observação
 *   (só Funcionário e Data são obrigatórios; "Horário"/"Turno" pode substituir
 *   Tipo/Entrada/Saída com textos como "18:00-02:00" ou "Folga").
 *
 * GRADE — como a escala costuma ser feita no Google Sheets: uma linha por
 *   funcionário e uma coluna por data. Cada célula tem o horário ou o tipo
 *   ("18-02", "Folga", "F", "BH"…). A aba pode ter vários blocos (semanas),
 *   cada um com sua própria linha de cabeçalho de datas.
 */

export type ImportLayout = 'list' | 'grid'

export type RawImportRow = {
  /** Localização na planilha, para mensagens ("Linha 5" / "Linha 5, col. C"). */
  ref: string
  /** Ordem de leitura. */
  order: number
  employeeName: string
  employeeCode: string | null
  date: string | null
  entries: ParsedEntry[]
  notes: string | null
  error: string | null
}

export type LayoutResult =
  { ok: true; layout: ImportLayout; rows: RawImportRow[] } | { ok: false; error: string }

export type ParseOptions = {
  templates: ShiftTemplateRef[]
  /** Ano usado em datas sem ano ("01/02"). */
  referenceYear: number
}

const HEADER_SCAN_ROWS = 30
export const MAX_IMPORT_ROWS = 3000

type ColumnKey =
  'employee' | 'code' | 'date' | 'type' | 'start' | 'end' | 'break' | 'shift' | 'special' | 'notes'

const HEADER_ALIASES: Record<ColumnKey, string[]> = {
  employee: [
    'funcionario',
    'funcionaria',
    'funcionarios',
    'colaborador',
    'colaboradora',
    'colaboradores',
    'nome',
    'nome do funcionario',
    'empregado',
    'equipe',
  ],
  code: ['matricula', 'codigo', 'cod', 'registro', 'id'],
  date: ['data', 'dia', 'date'],
  type: ['tipo', 'situacao', 'status', 'ocorrencia'],
  start: ['entrada', 'inicio', 'hora inicio', 'hora de inicio', 'hora entrada', 'hora de entrada'],
  end: ['saida', 'fim', 'termino', 'hora saida', 'hora de saida', 'hora fim', 'hora termino'],
  break: ['intervalo', 'pausa', 'intervalo min', 'intervalo minutos', 'intervalo em minutos'],
  shift: ['horario', 'turno', 'jornada', 'escala', 'expediente'],
  special: ['especial', 'horario especial'],
  notes: ['observacao', 'observacoes', 'obs', 'nota', 'notas', 'comentario', 'comentarios'],
}

function headerKey(value: CellValue): ColumnKey | null {
  if (typeof value !== 'string') return null
  const text = normalizeText(value.replace(/\(.*?\)/g, ' '))
    .replace(/[.:*]+/g, '')
    .trim()
  if (!text) return null
  for (const [key, aliases] of Object.entries(HEADER_ALIASES) as Array<[ColumnKey, string[]]>) {
    if (aliases.includes(text)) return key
  }
  return null
}

const columnLetter = (index: number): string => {
  let n = index + 1
  let letters = ''
  while (n > 0) {
    const rest = (n - 1) % 26
    letters = String.fromCharCode(65 + rest) + letters
    n = Math.floor((n - 1) / 26)
  }
  return letters
}

const isTruthy = (value: CellValue): boolean => {
  if (value === true) return true
  if (typeof value === 'number') return value === 1
  if (typeof value !== 'string') return false
  return ['sim', 's', 'x', 'true', '1', 'yes', 'especial'].includes(normalizeText(value))
}

const textOrNull = (value: CellValue): string | null => {
  const text = cellText(value)
  return text ? text.slice(0, 500) : null
}

// ---------------------------------------------------------------------------
// Detecção
// ---------------------------------------------------------------------------

type ListHeader = { row: number; columns: Partial<Record<ColumnKey, number>> }

function findListHeader(rows: CellValue[][]): ListHeader | null {
  for (let r = 0; r < Math.min(rows.length, HEADER_SCAN_ROWS); r++) {
    const columns: Partial<Record<ColumnKey, number>> = {}
    rows[r]?.forEach((cell, c) => {
      const key = headerKey(cell)
      if (key && columns[key] === undefined) columns[key] = c
    })
    if (columns.employee !== undefined && columns.date !== undefined) return { row: r, columns }
  }
  return null
}

/** Colunas de data de uma linha (cabeçalho da grade), com o ano ajustado na virada. */
function dateColumns(row: CellValue[], year: number): Map<number, string> | null {
  const found = new Map<number, string>()
  let previous: string | null = null
  let rollover = 0
  row.forEach((cell, c) => {
    const parsed = parseDateValue(cell, year + rollover)
    if (!parsed) return
    let iso = parsed.iso
    // "28/12, 29/12 … 02/01" sem ano: a virada passa para o ano seguinte.
    if (!parsed.hadYear && previous && iso < previous) {
      rollover += 1
      iso = parseDateValue(cell, year + rollover)?.iso ?? iso
    }
    previous = iso
    found.set(c, iso)
  })
  return found.size >= 2 ? found : null
}

export function detectLayout(rows: CellValue[][], referenceYear: number): ImportLayout | null {
  if (findListHeader(rows)) return 'list'
  for (let r = 0; r < Math.min(rows.length, HEADER_SCAN_ROWS); r++) {
    if (dateColumns(rows[r] ?? [], referenceYear)) return 'grid'
  }
  return null
}

// ---------------------------------------------------------------------------
// Lista
// ---------------------------------------------------------------------------

function parseListEntry(
  row: CellValue[],
  columns: Partial<Record<ColumnKey, number>>,
  templates: ShiftTemplateRef[],
): { entries: ParsedEntry[]; error: string | null } {
  const at = (key: ColumnKey): CellValue =>
    columns[key] === undefined ? null : (row[columns[key] as number] ?? null)

  const typeCell = at('type')
  const shiftCell = at('shift')
  const startCell = at('start')
  const endCell = at('end')
  const special = isTruthy(at('special'))

  let breakMinutes: number | null = null
  if (!isBlank(at('break'))) {
    breakMinutes = parseDurationMinutes(at('break'))
    if (breakMinutes === null) return { entries: [], error: 'intervalo inválido' }
  }

  const typeText = cellText(typeCell)
  const type = typeText ? parseEntryType(typeText) : null

  const fromText = (text: string) => {
    const parsed = parseEntryText(text, templates)
    if (!parsed.ok) return { entries: [], error: parsed.error }
    const entries = parsed.value.map((entry) =>
      entry.kind === 'work'
        ? {
            ...entry,
            breakMinutes: breakMinutes ?? entry.breakMinutes,
            isSpecial: entry.isSpecial || special,
          }
        : entry,
    )
    return { entries, error: null }
  }

  if (type && type !== 'work') return { entries: [{ kind: type }], error: null }

  if (!isBlank(startCell) || !isBlank(endCell)) {
    const startTime = parseTimeValue(startCell)
    const endTime = parseTimeValue(endCell)
    if (!startTime) return { entries: [], error: 'entrada inválida ou ausente' }
    if (!endTime) return { entries: [], error: 'saída inválida ou ausente' }
    if (startTime === endTime) return { entries: [], error: 'entrada e saída iguais' }
    return {
      entries: [
        {
          kind: 'work',
          startTime,
          endTime,
          breakMinutes,
          shiftTemplateId: null,
          isSpecial: special,
        },
      ],
      error: null,
    }
  }

  if (!isBlank(shiftCell)) return fromText(cellText(shiftCell))
  // Tipo com texto de horário/turno ("18-02", "Noite").
  if (typeText && !type) return fromText(typeText)
  if (type === 'work') return { entries: [], error: 'trabalho sem entrada e saída' }
  return { entries: [], error: 'informe o tipo ou o horário' }
}

function parseList(rows: CellValue[][], header: ListHeader, options: ParseOptions): RawImportRow[] {
  const { columns } = header
  const result: RawImportRow[] = []

  for (let r = header.row + 1; r < rows.length; r++) {
    const row = rows[r] ?? []
    if (row.every(isBlank)) continue

    const employeeName = cellText(row[columns.employee as number] ?? null)
    const employeeCode = columns.code === undefined ? null : textOrNull(row[columns.code] ?? null)
    const dateCell = row[columns.date as number] ?? null
    const ref = `Linha ${r + 1}`

    const base = {
      ref,
      order: result.length,
      employeeName,
      employeeCode,
      notes: columns.notes === undefined ? null : textOrNull(row[columns.notes] ?? null),
    }

    if (!employeeName && !employeeCode) {
      result.push({ ...base, date: null, entries: [], error: 'funcionário não informado' })
      continue
    }
    const date = parseDateValue(dateCell, options.referenceYear)
    if (!date) {
      result.push({
        ...base,
        date: null,
        entries: [],
        error: isBlank(dateCell) ? 'data não informada' : `data inválida "${cellText(dateCell)}"`,
      })
      continue
    }
    const { entries, error } = parseListEntry(row, columns, options.templates)
    result.push({ ...base, date: date.iso, entries, error })
  }
  return result
}

// ---------------------------------------------------------------------------
// Grade
// ---------------------------------------------------------------------------

function parseGrid(rows: CellValue[][], options: ParseOptions): RawImportRow[] {
  const result: RawImportRow[] = []
  let header: { dates: Map<number, string>; nameCol: number; codeCol: number | null } | null = null

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] ?? []
    const dates = dateColumns(row, options.referenceYear)
    if (dates) {
      const firstDateCol = Math.min(...dates.keys())
      let nameCol: number | null = null
      let codeCol: number | null = null
      for (let c = 0; c < firstDateCol; c++) {
        const key = headerKey(row[c] ?? null)
        if (key === 'employee' && nameCol === null) nameCol = c
        if (key === 'code' && codeCol === null) codeCol = c
      }
      header = { dates, nameCol: nameCol ?? (codeCol === 0 ? 1 : 0), codeCol }
      continue
    }
    if (!header) continue

    const employeeName = cellText(row[header.nameCol] ?? null)
    const employeeCode = header.codeCol === null ? null : textOrNull(row[header.codeCol] ?? null)
    if (!employeeName && !employeeCode) continue
    // Linha de dias da semana ("Seg", "Ter"…) ou títulos sob o cabeçalho.
    if (normalizeText(employeeName).match(/^(dia|dias|semana|data|datas)$/)) continue

    for (const [col, date] of header.dates) {
      const cell = row[col] ?? null
      if (cell === null || isBlank(cell)) continue
      const ref = `Linha ${r + 1}, col. ${columnLetter(col)}`
      const base = { ref, order: result.length, employeeName, employeeCode, date, notes: null }

      // Célula formatada como hora pura: horário de entrada sem saída.
      if (cell instanceof Date || typeof cell === 'number' || typeof cell === 'boolean') {
        result.push({ ...base, entries: [], error: `conteúdo não reconhecido "${cellText(cell)}"` })
        continue
      }
      const parsed = parseEntryText(cell, options.templates)
      result.push(
        parsed.ok
          ? { ...base, entries: parsed.value, error: null }
          : { ...base, entries: [], error: parsed.error },
      )
    }
  }
  return result
}

// ---------------------------------------------------------------------------
// Entrada principal
// ---------------------------------------------------------------------------

export function parseSheetRows(rows: CellValue[][], options: ParseOptions): LayoutResult {
  const listHeader = findListHeader(rows)
  let layout: ImportLayout
  let parsed: RawImportRow[]

  if (listHeader) {
    layout = 'list'
    parsed = parseList(rows, listHeader, options)
  } else if (detectLayout(rows, options.referenceYear) === 'grid') {
    layout = 'grid'
    parsed = parseGrid(rows, options)
  } else {
    return {
      ok: false,
      error:
        'Formato não reconhecido. Use o modelo (colunas Funcionário e Data) ou uma grade com os funcionários nas linhas e as datas no cabeçalho.',
    }
  }

  if (parsed.length === 0) {
    return { ok: false, error: 'Nenhum lançamento encontrado nesta aba.' }
  }
  if (parsed.length > MAX_IMPORT_ROWS) {
    return {
      ok: false,
      error: `A aba tem ${parsed.length} lançamentos; importe no máximo ${MAX_IMPORT_ROWS} por vez.`,
    }
  }
  return { ok: true, layout, rows: parsed }
}
