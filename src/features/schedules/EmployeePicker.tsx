import { useId, useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { EmployeeWithRelations } from '@/services/employees.service'
import { compareText, matchesSearch } from '@/utils/text'

const NO_DEPARTMENT = 'Sem setor'

type EmployeePickerProps = {
  label: string
  employees: EmployeeWithRelations[]
  selected: Set<string>
  onChange: (selected: Set<string>) => void
}

function toggle(set: Set<string>, values: string[], on: boolean): Set<string> {
  const next = new Set(set)
  for (const value of values) {
    if (on) next.add(value)
    else next.delete(value)
  }
  return next
}

/**
 * Seleção de funcionários por setor, com busca e "marcar todos" (aplicado aos
 * funcionários visíveis na busca). Usada no lançamento em massa.
 */
export function EmployeePicker({ label, employees, selected, onChange }: EmployeePickerProps) {
  const labelId = useId()
  const [search, setSearch] = useState('')

  const groups = useMemo(() => {
    const map = new Map<string, EmployeeWithRelations[]>()
    for (const employee of employees) {
      const name = employee.department?.name ?? NO_DEPARTMENT
      map.set(name, [...(map.get(name) ?? []), employee])
    }
    return [...map.entries()].sort(([a], [b]) =>
      a === NO_DEPARTMENT ? 1 : b === NO_DEPARTMENT ? -1 : compareText(a, b),
    )
  }, [employees])

  const visibleGroups = groups
    .map(
      ([name, members]) =>
        [
          name,
          members.filter((employee) =>
            matchesSearch(search, [employee.full_name, employee.display_name, name]),
          ),
        ] as const,
    )
    .filter(([, members]) => members.length > 0)

  const visibleIds = visibleGroups.flatMap(([, members]) => members.map((item) => item.id))
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id))
  const selectedCount = employees.filter((employee) => selected.has(employee.id)).length

  return (
    <section className="space-y-2" aria-labelledby={labelId}>
      <div className="flex items-center justify-between gap-2">
        <p id={labelId} className="text-sm font-medium">
          {label}{' '}
          <span className="font-normal text-muted-foreground">
            ({selectedCount} de {employees.length})
          </span>
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onChange(toggle(selected, visibleIds, !allVisibleSelected))}
        >
          {allVisibleSelected ? 'Desmarcar todos' : 'Marcar todos'}
        </Button>
      </div>
      <Input
        type="search"
        placeholder="Buscar funcionário ou setor"
        aria-label="Buscar funcionário"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className="max-h-60 overflow-y-auto rounded-md border">
        {visibleGroups.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">Nenhum funcionário encontrado.</p>
        ) : (
          visibleGroups.map(([name, members]) => {
            const ids = members.map((item) => item.id)
            const groupSelected = ids.every((id) => selected.has(id))
            return (
              <div key={name} className="border-b last:border-b-0">
                <label className="flex cursor-pointer items-center gap-2 bg-background/60 px-3 py-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={groupSelected}
                    onChange={(event) => onChange(toggle(selected, ids, event.target.checked))}
                    aria-label={`Marcar setor ${name}`}
                  />
                  {name}
                </label>
                <ul className="grid sm:grid-cols-2">
                  {members.map((employee) => (
                    <li key={employee.id}>
                      <label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm hover:bg-accent/40">
                        <input
                          type="checkbox"
                          className="size-4 shrink-0 accent-primary"
                          checked={selected.has(employee.id)}
                          onChange={(event) =>
                            onChange(toggle(selected, [employee.id], event.target.checked))
                          }
                        />
                        <span className="truncate">{employee.full_name}</span>
                        {employee.position?.name && (
                          <span className="truncate text-xs text-muted-foreground">
                            {employee.position.name}
                          </span>
                        )}
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })
        )}
      </div>
    </section>
  )
}
