import type { ImportPayloadItem } from '@/services/schedule-import.service'
import type { ScheduleEntryType } from '@/types/domain'

export type BulkEmployee = {
  id: string
  full_name: string
  hire_date: string | null
  termination_date: string | null
}

/** Campos do lançamento (formato de `toEntryFields`). */
export type BulkEntryFields = {
  entry_type: ScheduleEntryType
  shift_template_id: string | null
  start_time: string | null
  end_time: string | null
  break_minutes: number
  is_special: boolean
  notes: string | null
}

export type BulkPayload = {
  items: ImportPayloadItem[]
  /** Combinações funcionário × dia fora do contrato (antes da admissão ou após o desligamento). */
  outsideContract: Array<{ employeeName: string; date: string }>
}

/**
 * Monta os lançamentos do lançamento em massa: um por funcionário × dia, na
 * ordem da tela. Dias fora do contrato do funcionário são deixados de fora
 * (o banco também os recusaria). O rótulo de cada item é o nome do
 * funcionário, usado pelo banco nas mensagens de erro.
 */
export function buildBulkPayload(
  employees: BulkEmployee[],
  dates: string[],
  fields: BulkEntryFields,
): BulkPayload {
  const items: ImportPayloadItem[] = []
  const outsideContract: BulkPayload['outsideContract'] = []
  const sortedDates = [...new Set(dates)].sort()

  for (const employee of employees) {
    for (const date of sortedDates) {
      const employed =
        (!employee.hire_date || date >= employee.hire_date) &&
        (!employee.termination_date || date <= employee.termination_date)
      if (!employed) {
        outsideContract.push({ employeeName: employee.full_name, date })
        continue
      }
      items.push({
        row: employee.full_name,
        employee_id: employee.id,
        work_date: date,
        ...fields,
      })
    }
  }
  return { items, outsideContract }
}
