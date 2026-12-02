import type { Json } from '@/types/database.types'
import type { ScheduleEntryType } from '@/types/domain'
import { formatDate, formatShiftRange } from '@/utils/datetime'
import { ENTRY_TYPE_META } from '@/utils/schedule'

export type HistoryEventInput = {
  table_name: string
  action: 'insert' | 'update' | 'delete'
  changed_fields: string[] | null
  old_data: Json | null
  new_data: Json | null
  employee_name: string | null
}

export type HistoryDescription = { title: string; detail?: string }

type EntryData = {
  work_date?: string
  entry_type?: ScheduleEntryType
  start_time?: string | null
  end_time?: string | null
  break_minutes?: number
  is_special?: boolean
  notes?: string | null
  published_version?: number
  status?: string
}

const FIELD_LABELS: Record<string, string> = {
  entry_type: 'tipo',
  start_time: 'início',
  end_time: 'término',
  break_minutes: 'intervalo',
  is_special: 'horário especial',
  notes: 'observações',
  shift_template_id: 'modelo de turno',
  work_date: 'data',
  employee_id: 'funcionário',
}

/** Campos técnicos que mudam como efeito colateral e não interessam ao gerente. */
const NOISE_FIELDS = new Set([
  'starts_at',
  'ends_at',
  'is_overnight',
  'has_unpublished_changes',
  'updated_by',
])

function asEntry(value: Json | null): EntryData {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as EntryData) : {}
}

/** "Trabalho 18:00 – 02:00 (+1)" | "Folga" */
export function describeEntry(data: EntryData): string {
  const type = data.entry_type ?? 'work'
  if (type === 'work' && data.start_time && data.end_time) {
    const special = data.is_special ? ' (especial)' : ''
    return `${formatShiftRange(data.start_time, data.end_time)}${special}`
  }
  return ENTRY_TYPE_META[type]?.label ?? type
}

/** Retorna null para eventos sem relevância (ex.: apenas a flag de pendências). */
export function describeHistoryEvent(event: HistoryEventInput): HistoryDescription | null {
  const oldData = asEntry(event.old_data)
  const newData = asEntry(event.new_data)
  const relevant = (event.changed_fields ?? []).filter((field) => !NOISE_FIELDS.has(field))

  if (event.table_name === 'schedule_periods') {
    if (event.action === 'insert') return { title: 'Criou a escala da semana' }
    if (event.action === 'delete') return { title: 'Excluiu a escala' }
    if (relevant.includes('published_version')) {
      return { title: `Publicou a versão ${newData.published_version ?? ''}`.trim() }
    }
    if (relevant.includes('status') && newData.status === 'archived')
      return { title: 'Arquivou a escala' }
    if (relevant.includes('deleted_at')) return { title: 'Removeu a escala' }
    if (relevant.includes('notes')) return { title: 'Alterou as observações da escala' }
    return null
  }

  if (event.table_name !== 'schedule_entries') return null

  const who = event.employee_name ?? 'funcionário'
  if (event.action === 'insert') {
    return {
      title: `Adicionou ${describeEntry(newData)} para ${who}`,
      detail: newData.work_date ? formatDate(newData.work_date) : undefined,
    }
  }
  if (event.action === 'delete') {
    return {
      title: `Removeu ${describeEntry(oldData)} de ${who}`,
      detail: oldData.work_date ? formatDate(oldData.work_date) : undefined,
    }
  }

  if (relevant.length === 0) return null
  const date = newData.work_date ?? oldData.work_date
  const fields = relevant.map((field) => FIELD_LABELS[field] ?? field).join(', ')
  const before = describeEntry(oldData)
  const after = describeEntry(newData)
  return {
    title: `Alterou ${fields} de ${who}`,
    detail: [date ? formatDate(date) : null, before !== after ? `${before} → ${after}` : null]
      .filter(Boolean)
      .join(' · '),
  }
}
