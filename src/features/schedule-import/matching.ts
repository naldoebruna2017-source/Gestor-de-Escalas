import { normalizeText } from '@/features/schedule-import/cells'
import type { RawImportRow } from '@/features/schedule-import/layouts'
import type { EmploymentStatus } from '@/types/domain'

/**
 * Associação entre os nomes/matrículas da planilha e os funcionários
 * cadastrados. A associação automática só acontece quando é inequívoca;
 * os demais nomes são associados manualmente na pré-visualização.
 */

export type MatchEmployee = {
  id: string
  fullName: string
  displayName: string | null
  registrationCode: string | null
  status: EmploymentStatus
  terminationDate: string | null
  contractWeeklyMinutes: number
}

/** Valor da associação: id do funcionário, "ignorar" ou indefinido (pendente). */
export type MappingValue = string | typeof IGNORE
export const IGNORE = '__ignore__'

export type SheetPerson = {
  key: string
  name: string
  code: string | null
  rowCount: number
  /** Associação automática encontrada (null = pendente). */
  suggestedId: string | null
}

export function personKey(name: string, code: string | null): string {
  return `${normalizeText(name)}|${normalizeText(code ?? '')}`
}

function uniqueMatch(
  employees: MatchEmployee[],
  predicate: (employee: MatchEmployee) => boolean,
): MatchEmployee | null {
  const found = employees.filter(predicate)
  return found.length === 1 ? (found[0] as MatchEmployee) : null
}

/** Associação automática, por ordem de confiança: matrícula, nome completo, nome curto, primeiro nome. */
export function suggestEmployee(
  name: string,
  code: string | null,
  employees: MatchEmployee[],
): MatchEmployee | null {
  const normalizedCode = normalizeText(code ?? '')
  if (normalizedCode) {
    const byCode = uniqueMatch(
      employees,
      (employee) => normalizeText(employee.registrationCode ?? '') === normalizedCode,
    )
    if (byCode) return byCode
  }

  const normalizedName = normalizeText(name)
  if (!normalizedName) return null

  return (
    uniqueMatch(employees, (employee) => normalizeText(employee.fullName) === normalizedName) ??
    uniqueMatch(
      employees,
      (employee) => normalizeText(employee.displayName ?? '') === normalizedName,
    ) ??
    (normalizedName.includes(' ')
      ? null
      : uniqueMatch(
          employees,
          (employee) => normalizeText(employee.fullName).split(' ')[0] === normalizedName,
        ))
  )
}

/** Pessoas distintas encontradas na planilha, com a sugestão de associação. */
export function collectPeople(rows: RawImportRow[], employees: MatchEmployee[]): SheetPerson[] {
  const people = new Map<string, SheetPerson>()
  for (const row of rows) {
    if (!row.employeeName && !row.employeeCode) continue
    const key = personKey(row.employeeName, row.employeeCode)
    const existing = people.get(key)
    if (existing) {
      existing.rowCount += 1
      continue
    }
    people.set(key, {
      key,
      name: row.employeeName || (row.employeeCode ?? ''),
      code: row.employeeCode,
      rowCount: 1,
      suggestedId: suggestEmployee(row.employeeName, row.employeeCode, employees)?.id ?? null,
    })
  }
  return [...people.values()]
}

export function initialMapping(people: SheetPerson[]): Record<string, MappingValue> {
  const mapping: Record<string, MappingValue> = {}
  for (const person of people) {
    if (person.suggestedId) mapping[person.key] = person.suggestedId
  }
  return mapping
}
