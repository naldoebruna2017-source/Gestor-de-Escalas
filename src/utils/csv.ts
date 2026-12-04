/**
 * CSV no padrão do Excel em português: separador ";", vírgula decimal e BOM
 * UTF-8 (acentos corretos ao abrir com dois cliques).
 */

const FORMULA_PREFIX = /^[=+\-@\t\r]/

/** Escapa um valor; neutraliza fórmulas (proteção contra CSV injection). */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  let text = typeof value === 'number' ? formatCsvNumber(value) : value
  if (typeof value === 'string' && FORMULA_PREFIX.test(text)) text = `'${text}`
  if (/[";\n\r]/.test(text)) text = `"${text.replace(/"/g, '""')}"`
  return text
}

export function formatCsvNumber(value: number, decimals = 2): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(decimals).replace('.', ',')
}

export function toCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string {
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(';'))
  return `﻿${lines.join('\r\n')}\r\n`
}

/** Dispara o download de um CSV no navegador. */
export function downloadCsv(fileName: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
