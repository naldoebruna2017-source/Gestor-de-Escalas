import type { EmployeeWithRelations } from '@/services/employees.service'
import type { ScheduleEntry } from '@/services/schedules.service'
import type { RuleEntry, ScheduleWarning } from '@/utils/schedule-rules'
import { compareText } from '@/utils/text'

export type ScheduleRow = {
  employee: EmployeeWithRelations
  /** Lançamentos por data ('YYYY-MM-DD'), ordenados pelo horário de início. */
  cells: Record<string, ScheduleEntry[]>
}

/**
 * Funcionários exibidos na semana:
 * - ativos/afastados não arquivados;
 * - desligados cuja data de desligamento cai na semana ou depois;
 * - qualquer funcionário que já tenha lançamento na semana (mesmo arquivado),
 *   para que nenhum lançamento fique invisível.
 * Ordenação: setor (sem setor por último) e nome.
 */
export function buildScheduleRows(
  employees: EmployeeWithRelations[],
  periodEntries: ScheduleEntry[],
  weekStart: string,
): ScheduleRow[] {
  const withEntries = new Set(periodEntries.map((entry) => entry.employee_id))

  const visible = employees.filter((employee) => {
    if (withEntries.has(employee.id)) return true
    if (employee.deleted_at) return false
    if (employee.status === 'terminated') {
      return employee.termination_date !== null && employee.termination_date >= weekStart
    }
    return true
  })

  visible.sort((a, b) => {
    const da = a.department?.name
    const db = b.department?.name
    if (da !== db) {
      if (!da) return 1
      if (!db) return -1
      return compareText(da, db)
    }
    return compareText(a.full_name, b.full_name)
  })

  return visible.map((employee) => {
    const cells: Record<string, ScheduleEntry[]> = {}
    for (const entry of periodEntries) {
      if (entry.employee_id !== employee.id) continue
      ;(cells[entry.work_date] ??= []).push(entry)
    }
    for (const list of Object.values(cells)) {
      list.sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''))
    }
    return { employee, cells }
  })
}

export function toRuleEntries(entries: ScheduleEntry[]): RuleEntry[] {
  return entries.map((entry) => ({
    id: entry.id,
    employeeId: entry.employee_id,
    workDate: entry.work_date,
    entryType: entry.entry_type,
    startTime: entry.start_time,
    endTime: entry.end_time,
    breakMinutes: entry.break_minutes,
  }))
}

/** Índice de avisos por funcionário e por "funcionário|data". */
export function indexWarnings(warnings: ScheduleWarning[]) {
  const byCell = new Map<string, ScheduleWarning[]>()
  const byEmployee = new Map<string, ScheduleWarning[]>()
  for (const warning of warnings) {
    const employeeList = byEmployee.get(warning.employeeId) ?? []
    employeeList.push(warning)
    byEmployee.set(warning.employeeId, employeeList)
    if (warning.date) {
      const key = `${warning.employeeId}|${warning.date}`
      const cellList = byCell.get(key) ?? []
      cellList.push(warning)
      byCell.set(key, cellList)
    }
  }
  return { byCell, byEmployee }
}
