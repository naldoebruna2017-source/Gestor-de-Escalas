import { Plus } from 'lucide-react'

import { AbsenceMarker } from '@/features/schedules/AbsenceMarker'
import { CellWarnings } from '@/features/schedules/CellWarnings'
import { EntryChip } from '@/features/schedules/EntryChip'
import type { ScheduleRow } from '@/features/schedules/schedule-view-model'
import { cn } from '@/lib/utils'
import type { ScheduleEntry } from '@/services/schedules.service'
import type { AbsenceType } from '@/types/domain'
import { formatDuration, formatWeekday } from '@/utils/datetime'
import { employeeNickname } from '@/utils/text'
import type { EmployeeWeekSummary, ScheduleWarning } from '@/utils/schedule-rules'
import { formatDayMonth } from '@/utils/week'

export type CellTarget = { employeeId: string; date: string; entry?: ScheduleEntry }

type ScheduleGridProps = {
  rows: ScheduleRow[]
  dates: string[]
  today: string
  readOnly: boolean
  templateCodes: Map<string, string | null>
  summaries: Map<string, EmployeeWeekSummary>
  warningsByCell: Map<string, ScheduleWarning[]>
  warningsByEmployee: Map<string, ScheduleWarning[]>
  /** Ausências aprovadas por "funcionário|data". */
  absenceByCell: Map<string, AbsenceType>
  onSelect: (target: CellTarget) => void
  /** Abre a escala individual da semana do funcionário. */
  onOpenEmployee: (employeeId: string) => void
}

export function EmployeeTotals({
  summary,
  contractMinutes,
  weeklyWarnings,
}: {
  summary: EmployeeWeekSummary | undefined
  contractMinutes: number
  weeklyWarnings: ScheduleWarning[]
}) {
  const net = summary?.netMinutes ?? 0
  const over = net > contractMinutes
  return (
    <div className="text-right text-xs leading-tight tabular-nums">
      <p
        className={cn(
          'font-semibold',
          over ? 'text-warning' : net > 0 ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {formatDuration(net)}
        <span className="font-normal text-muted-foreground">
          {' '}
          / {formatDuration(contractMinutes)}
        </span>
      </p>
      {summary && summary.nightMinutes > 0 && (
        <p className="text-muted-foreground">{formatDuration(summary.nightMinutes)} not.</p>
      )}
      {weeklyWarnings.length > 0 && (
        <div className="mt-0.5 flex justify-end">
          <CellWarnings warnings={weeklyWarnings} />
        </div>
      )}
    </div>
  )
}

/** Grade semanal funcionário × dia (telas médias e grandes). */
export function ScheduleGrid({
  rows,
  dates,
  today,
  readOnly,
  templateCodes,
  summaries,
  warningsByCell,
  warningsByEmployee,
  absenceByCell,
  onSelect,
  onOpenEmployee,
}: ScheduleGridProps) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[1000px] table-fixed border-collapse text-sm">
        <caption className="sr-only">Escala semanal por funcionário e dia</caption>
        <colgroup>
          <col className="w-48" />
          {dates.map((date) => (
            <col key={date} />
          ))}
          <col className="w-28" />
        </colgroup>
        <thead>
          <tr className="border-b bg-muted/40">
            <th
              scope="col"
              className="sticky left-0 z-10 w-52 bg-card px-3 py-2 text-left font-medium text-muted-foreground"
            >
              Funcionário
            </th>
            {dates.map((date) => (
              <th
                key={date}
                scope="col"
                className={cn(
                  'px-1.5 py-2 text-center font-medium',
                  date === today ? 'text-special' : 'text-muted-foreground',
                )}
                aria-current={date === today ? 'date' : undefined}
              >
                <span className="block text-xs capitalize">{formatWeekday(date, 'short')}</span>
                <span className="block tabular-nums">{formatDayMonth(date)}</span>
              </th>
            ))}
            <th scope="col" className="px-3 py-2 text-right font-medium text-muted-foreground">
              Semana
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ employee, cells }, rowIndex) => {
            const previousDepartment = rows[rowIndex - 1]?.employee.department?.name
            const department = employee.department?.name
            const showGroup = rowIndex === 0 || previousDepartment !== department
            const employeeWarnings = warningsByEmployee.get(employee.id) ?? []
            return [
              showGroup && (
                <tr key={`group-${department ?? 'none'}`} className="bg-background/60">
                  <th
                    scope="colgroup"
                    colSpan={dates.length + 2}
                    className="sticky left-0 px-3 pt-3 pb-1 text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase"
                  >
                    {department ?? 'Sem setor'}
                  </th>
                </tr>
              ),
              <tr key={employee.id} className="border-b last:border-b-0 hover:bg-muted/20">
                <th
                  scope="row"
                  aria-label={employee.full_name}
                  className="sticky left-0 z-10 bg-card px-3 py-2 text-left font-normal"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden
                      className="size-2.5 shrink-0 rounded-full border border-border"
                      style={{ backgroundColor: employee.color ?? 'transparent' }}
                    />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenEmployee(employee.id)}
                        title={`Ver a escala da semana de ${employee.full_name}`}
                        className="block max-w-full cursor-pointer truncate rounded-sm text-left font-medium underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        {employee.full_name}
                      </button>
                      <p className="truncate text-xs text-muted-foreground">
                        {[employeeNickname(employee), employee.position?.name]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </p>
                    </div>
                  </div>
                </th>
                {dates.map((date) => {
                  const entries = cells[date] ?? []
                  const cellWarnings = warningsByCell.get(`${employee.id}|${date}`)
                  return (
                    <td
                      key={date}
                      className={cn(
                        'group/cell h-14 border-l px-1 py-1 align-top',
                        date === today && 'bg-special/5',
                      )}
                    >
                      <div className="flex h-full flex-col gap-1">
                        {absenceByCell.has(`${employee.id}|${date}`) && (
                          <AbsenceMarker
                            type={absenceByCell.get(`${employee.id}|${date}`) as AbsenceType}
                          />
                        )}
                        {entries.map((entry) => (
                          <EntryChip
                            key={entry.id}
                            entry={entry}
                            employeeName={employee.full_name}
                            templateCode={
                              entry.shift_template_id
                                ? templateCodes.get(entry.shift_template_id)
                                : null
                            }
                            disabled={readOnly}
                            onClick={() => onSelect({ employeeId: employee.id, date, entry })}
                          />
                        ))}
                        <div className="mt-auto flex items-center justify-between">
                          <CellWarnings warnings={cellWarnings} />
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => onSelect({ employeeId: employee.id, date })}
                              aria-label={`Adicionar lançamento para ${employee.full_name} em ${formatDayMonth(date)}`}
                              className={cn(
                                'ml-auto flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                entries.length > 0 && 'opacity-0 group-hover/cell:opacity-100',
                              )}
                            >
                              <Plus className="size-3.5" aria-hidden />
                            </button>
                          )}
                        </div>
                      </div>
                    </td>
                  )
                })}
                <td className="border-l px-3 py-2 align-top">
                  <EmployeeTotals
                    summary={summaries.get(employee.id)}
                    contractMinutes={employee.contract_weekly_minutes}
                    weeklyWarnings={employeeWarnings.filter((warning) => !warning.date)}
                  />
                </td>
              </tr>,
            ]
          })}
        </tbody>
      </table>
    </div>
  )
}
