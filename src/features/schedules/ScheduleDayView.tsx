import { Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { AbsenceMarker } from '@/features/schedules/AbsenceMarker'
import { CellWarnings } from '@/features/schedules/CellWarnings'
import { EntryChip } from '@/features/schedules/EntryChip'
import type { CellTarget } from '@/features/schedules/ScheduleGrid'
import type { ScheduleRow } from '@/features/schedules/schedule-view-model'
import { cn } from '@/lib/utils'
import type { AbsenceType } from '@/types/domain'
import { formatWeekday } from '@/utils/datetime'
import { employeeNickname } from '@/utils/text'
import type { ScheduleWarning } from '@/utils/schedule-rules'
import { formatDayMonth } from '@/utils/week'

type ScheduleDayViewProps = {
  rows: ScheduleRow[]
  dates: string[]
  today: string
  selectedDate: string
  onSelectDate: (date: string) => void
  readOnly: boolean
  templateCodes: Map<string, string | null>
  warningsByCell: Map<string, ScheduleWarning[]>
  absenceByCell: Map<string, AbsenceType>
  onSelect: (target: CellTarget) => void
  /** Abre a escala individual da semana do funcionário. */
  onOpenEmployee: (employeeId: string) => void
}

/** Visão por dia para smartphones. */
export function ScheduleDayView({
  rows,
  dates,
  today,
  selectedDate,
  onSelectDate,
  readOnly,
  templateCodes,
  warningsByCell,
  absenceByCell,
  onSelect,
  onOpenEmployee,
}: ScheduleDayViewProps) {
  return (
    <div className="space-y-3">
      <div
        role="tablist"
        aria-label="Dias da semana"
        className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1"
      >
        {dates.map((date) => {
          const selected = date === selectedDate
          const count = rows.reduce((sum, row) => sum + (row.cells[date]?.length ?? 0), 0)
          return (
            <button
              key={date}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onSelectDate(date)}
              className={cn(
                'flex min-w-12 shrink-0 cursor-pointer flex-col items-center rounded-lg border px-2 py-1.5 text-xs transition-colors',
                selected
                  ? 'border-special/60 bg-special-muted text-foreground'
                  : 'text-muted-foreground hover:bg-accent',
              )}
            >
              <span className={cn('capitalize', date === today && 'font-semibold text-special')}>
                {formatWeekday(date, 'short')}
              </span>
              <span className="font-medium tabular-nums">{formatDayMonth(date)}</span>
              <span className="text-[10px] tabular-nums opacity-70">{count}</span>
            </button>
          )
        })}
      </div>

      <ul
        className="divide-y rounded-lg border"
        role="tabpanel"
        aria-label={`Escala de ${formatDayMonth(selectedDate)}`}
      >
        {rows.map(({ employee, cells }) => {
          const entries = cells[selectedDate] ?? []
          const nickname = employeeNickname(employee)
          return (
            <li key={employee.id} className="flex items-start gap-3 p-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-full border border-border"
                    style={{ backgroundColor: employee.color ?? 'transparent' }}
                  />
                  <p className="min-w-0 truncate text-sm font-medium">
                    <button
                      type="button"
                      onClick={() => onOpenEmployee(employee.id)}
                      aria-label={`Ver a escala da semana de ${employee.full_name}`}
                      className="cursor-pointer rounded-sm text-left underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {employee.full_name}
                    </button>
                    {nickname && (
                      <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                        {nickname}
                      </span>
                    )}
                  </p>
                  <CellWarnings warnings={warningsByCell.get(`${employee.id}|${selectedDate}`)} />
                </div>
                {absenceByCell.has(`${employee.id}|${selectedDate}`) && (
                  <div className="w-44">
                    <AbsenceMarker
                      type={absenceByCell.get(`${employee.id}|${selectedDate}`) as AbsenceType}
                    />
                  </div>
                )}
                {entries.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {entries.map((entry) => (
                      <div key={entry.id} className="w-36">
                        <EntryChip
                          entry={entry}
                          employeeName={employee.full_name}
                          templateCode={
                            entry.shift_template_id
                              ? templateCodes.get(entry.shift_template_id)
                              : null
                          }
                          disabled={readOnly}
                          onClick={() =>
                            onSelect({ employeeId: employee.id, date: selectedDate, entry })
                          }
                        />
                      </div>
                    ))}
                  </div>
                ) : absenceByCell.has(`${employee.id}|${selectedDate}`) ? null : (
                  <p className="text-xs text-muted-foreground">Sem lançamento</p>
                )}
              </div>
              {!readOnly && (
                <Button
                  variant="outline"
                  size="icon-sm"
                  onClick={() => onSelect({ employeeId: employee.id, date: selectedDate })}
                  aria-label={`Adicionar lançamento para ${employee.full_name}`}
                >
                  <Plus aria-hidden />
                </Button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
