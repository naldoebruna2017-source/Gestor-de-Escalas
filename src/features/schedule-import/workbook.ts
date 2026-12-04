import type { CellValue } from '@/features/schedule-import/cells'
import { AppError } from '@/lib/errors'
import { toCsv } from '@/utils/csv'

/** Uma aba da planilha como matriz de células. */
export type SheetTable = { name: string; rows: CellValue[][] }

export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const ACCEPTED_FILE_TYPES = '.xlsx,.csv,.txt'

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/** Separador mais provável (";" no Brasil, "," ou tabulação), fora de aspas. */
function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const counts = new Map<string, number>([
    [';', 0],
    [',', 0],
    ['\t', 0],
  ])
  let quoted = false
  for (const char of firstLine) {
    if (char === '"') quoted = !quoted
    else if (!quoted && counts.has(char)) counts.set(char, (counts.get(char) ?? 0) + 1)
  }
  let best = ';'
  for (const [delimiter, count] of counts) {
    if (count > (counts.get(best) ?? 0)) best = delimiter
  }
  return best
}

/** Parser CSV (RFC 4180): aspas, aspas duplicadas e quebras de linha em campos. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, '')
  const delimiter = detectDelimiter(text)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i] as string
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        field += char
      }
      continue
    }
    if (char === '"' && field === '') {
      quoted = true
    } else if (char === delimiter) {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

/** Decodifica texto em UTF-8 ou, se inválido, Windows-1252 (CSV salvo pelo Excel). */
export function decodeText(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}

// ---------------------------------------------------------------------------
// Arquivo
// ---------------------------------------------------------------------------

function isZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04
}

/** Assinatura OLE2 dos .xls antigos (Excel 97-2003). */
function isLegacyXls(bytes: Uint8Array): boolean {
  return bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0
}

const trimRows = (rows: CellValue[][]): CellValue[][] =>
  rows.map((row) => row.map((cell) => (typeof cell === 'string' ? cell.trim() || null : cell)))

/**
 * Lê um .xlsx (todas as abas) ou um .csv. O tipo é decidido pelo conteúdo,
 * não pela extensão.
 */
export async function readWorkbook(buffer: ArrayBuffer, fileName: string): Promise<SheetTable[]> {
  if (buffer.byteLength === 0) throw new AppError('O arquivo está vazio.')
  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new AppError('O arquivo excede o limite de 10 MB.')
  }
  const bytes = new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength))

  if (isLegacyXls(bytes)) {
    throw new AppError(
      'Arquivos .xls (Excel 97-2003) não são suportados. Salve a planilha como .xlsx ou .csv.',
    )
  }

  if (isZip(bytes)) {
    const { default: readXlsx } = await import('read-excel-file/browser')
    let sheets: Awaited<ReturnType<typeof readXlsx>>
    try {
      sheets = await readXlsx(new Uint8Array(buffer))
    } catch {
      throw new AppError(
        'Não foi possível ler a planilha. Confirme se o arquivo é um .xlsx válido.',
      )
    }
    return sheets
      .map((sheet) => ({ name: sheet.sheet, rows: trimRows(sheet.data as CellValue[][]) }))
      .filter((sheet) => sheet.rows.some((row) => row.some((cell) => cell !== null)))
  }

  const text = decodeText(buffer)
  if (text.includes('\u0000')) {
    throw new AppError('Formato de arquivo não suportado. Use .xlsx ou .csv.')
  }
  const rows = trimRows(parseCsv(text))
  const name = fileName.replace(/\.[^.]+$/, '') || 'Planilha'
  return rows.some((row) => row.some((cell) => cell !== null)) ? [{ name, rows }] : []
}

// ---------------------------------------------------------------------------
// Modelo padrão
// ---------------------------------------------------------------------------

export const TEMPLATE_HEADER = [
  'Funcionário',
  'Matrícula',
  'Data',
  'Tipo',
  'Entrada',
  'Saída',
  'Intervalo (min)',
  'Especial',
  'Observação',
] as const

/** CSV do modelo padrão (só o cabeçalho; separador ";" e BOM para o Excel). */
export function templateCsv(): string {
  return toCsv([...TEMPLATE_HEADER], [])
}
