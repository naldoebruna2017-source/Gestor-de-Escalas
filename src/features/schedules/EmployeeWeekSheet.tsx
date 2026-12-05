import { AlertTriangle, CalendarOff, Info, Moon } from 'lucide-react'

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { ENTRY_CHIP_CLASSES } from '@/features/schedules/entry-styles'
import { entryLabel } from '@/features/schedules/entry-format'
import type { ScheduleRow } from '@/features/schedules/schedule-view-model'
import { cn } from '@/lib/utils'
import type { SchedulePeriod } from '@/services/schedules.service'
import type { AbsenceType } from '@/types/domain'
import { capitalize, formatDuration, formatWeekday, shiftDurationMinutes } from '@/utils/datetime'
import { ENTRY_TYPE_META } from '@/utils/schedule'
import type { EmployeeWeekSummary, ScheduleWarning } from '@/utils/schedule-rules'
import { employeeNickname } from '@/utils/text'
import { formatDayMonth, formatWeekRange } from '@/utils/week'

type EmployeeWeekSheetProps = {
  /** Linha do funcionário na escala geral (null = fechado). */
  row: ScheduleRow | null
  period: SchedulePeriod
  dates: string[]
  today: string
  summary: EmployeeWeekSummary | undefined
  /** Alertas do funcionário (diários e semanais). */
  warnings: ScheduleWarning[]
  /** Ausências aprovadas por "funcionário|data". */
  absenceByCell: Map<string, AbsenceType>
  templateNames: Map<string, string>
  onClose: () => void
}

/**
 * Escala da semana de um funcionário, dia a dia (somente leitura). Mostra os
 * mesmos dados da escala geral — o rascunho atual — sem permitir edição.
 */
export function EmployeeWeekSheet({ row, onClose, ...rest }: EmployeeWeekSheetProps) {
  return (
    <Sheet open={row !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {row && <EmployeeWeekContent row={row} {...rest} />}
      </SheetContent>
    </Sheet>
  )
}

function EmployeeWeekContent({
  row,
  period,
  dates,
  today,
  summary,
  warnings,
  absenceByCell,
  templateNames,
}: Omit<EmployeeWeekSheetProps, 'row' | 'onClose'> & { row: ScheduleRow }) {
  const { employee, cells } = row
  const subtitle = [
    employeeNickname(employee),
    employee.position?.name,
    employee.department?.name,
  ].filter(Boolean)
  const net = summary?.netMinutes ?? 0
  const contract = employee.contract_weekly_minutes
  const offDays = dates.filter((date) =>
    (cells[date] ?? []).some((entry) => entry.entry_type !== 'work'),
  ).length
  const weeklyWarnings = warnings.filter((warning) => !warning.date)
  const pending = period.status === 'draft' || period.has_unpublished_changes

  return (
    <div className="space-y-5 px-4 pb-6">
      <SheetHeader className="px-0">
        <SheetTitle className="flex items-center gap-2">
          <span
            aria-hidden
            className="size-3 shrink-0 rounded-full border border-border"
            style={{ backgroundColor: employee.color ?? 'transparent' }}
          />
          {employee.full_name}
        </SheetTitle>
        <SheetDescription>
          {subtitle.length > 0 && <span className="block">{subtitle.join(' · ')}</span>}
          Semana de{' '}
          {formatWeekRange(dates[0] ?? period.start_date, dates.at(-1) ?? period.end_date)}
        </SheetDescription>
      </SheetHeader>

      {pending && (
        <p className="rounded-md border border-warning/40 bg-warning-muted px-3 py-2 text-xs text-warning">
          {period.status === 'draft'
            ? 'Rascunho: esta escala ainda não foi publicada para o funcionário.'
            : 'Há alterações no rascunho que ainda não foram publicadas para o funcionário.'}
        </p>
      )}

      <dl className="grid grid-cols-3 gap-2 text-center" aria-label="Totais da semana">
        <div className="rounded-lg border p-2">
          <dt className="text-[11px] text-muted-foreground">Horas</dt>
          <dd
            className={cn('text-sm font-semibold tabular-nums', net > contract && 'text-warning')}
          >
            {formatDuration(net)}
            <span className="block text-[11px] font-normal text-muted-foreground">
              de {formatDuration(contract)}
            </span>
          </dd>
        </div>
        <div className="rounded-lg border p-2">
          <dt className="text-[11px] text-muted-foreground">Dias de trabalho</dt>
          <dd className="text-sm font-semibold tabular-nums">{summary?.workDays ?? 0}</dd>
        </div>
        <div className="rounded-lg border p-2">
          <dt className="text-[11px] text-muted-foreground">Folgas/ausências</dt>
          <dd className="text-sm font-semibold tabular-nums">{offDays}</dd>
        </div>
      </dl>
      {summary && summary.nightMinutes > 0 && (
        <p className="-mt-3 text-xs text-muted-foreground">
          Inclui {formatDuration(summary.nightMinutes)} em horário noturno.
        </p>
      )}

      <ol className="divide-y rounded-lg border" aria-label="Dias da semana">
        {dates.map((date) => {
          const entries = cells[date] ?? []
          const absence = absenceByCell.get(`${employee.id}|${date}`)
          const dayWarnings = warnings.filter((warning) => warning.date === date)
          return (
            <li
              key={date}
              className={cn('flex gap-3 px-3 py-2.5', date === today && 'bg-special/5')}
              aria-current={date === today ? 'date' : undefined}
            >
              <div className="w-12 shrink-0 text-xs leading-tight">
                <p
                  className={cn(
                    'font-medium capitalize',
                    date === today ? 'text-special' : 'text-muted-foreground',
                  )}
                >
                  {capitalize(formatWeekday(date, 'short'))}
                </p>
                <p className="tabular-nums">{formatDayMonth(date)}</p>
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                {absence && (
                  <p
                    className={cn(
                      'flex items-center gap-1.5 rounded-md border border-dashed px-2 py-1 text-xs font-medium',
                      ENTRY_CHIP_CLASSES[absence],
                    )}
                  >
                    <CalendarOff className="size-3.5 shrink-0" aria-hidden />
                    Ausência aprovada: {ENTRY_TYPE_META[absence].label}
                  </p>
                )}
                {entries.map((entry) => {
                  const isWork = entry.entry_type === 'work' && entry.start_time && entry.end_time
                  const tone =
                    entry.entry_type === 'work' && entry.is_special ? 'special' : entry.entry_type
                  const templateName = entry.shift_template_id
                    ? templateNames.get(entry.shift_template_id)
                    : undefined
                  return (
                    <div
                      key={entry.id}
                      className={cn(
                        'rounded-md border px-2 py-1.5 text-xs',
                        ENTRY_CHIP_CLASSES[tone],
                      )}
                    >
                      <p className="flex items-center gap-1.5 font-medium tabular-nums">
                        {entryLabel(entry)}
                        {entry.is_overnight && (
                          <Moon className="size-3 shrink-0" aria-label="termina no dia seguinte" />
                        )}
                        {isWork && (
                          <span className="ml-auto font-normal opacity-80">
                            {formatDuration(
                              shiftDurationMinutes(
                                entry.start_time as string,
                                entry.end_time as string,
                              ) - entry.break_minutes,
                            )}
                          </span>
                        )}
                      </p>
                      {(isWork || templateName || entry.is_special) && (
                        <p className="mt-0.5 opacity-80">
                          {[
                            templateName,
                            isWork && entry.break_minutes > 0
                              ? `intervalo ${formatDuration(entry.break_minutes)}`
                              : isWork
                                ? 'sem intervalo'
                                : null,
                            entry.is_special ? 'horário especial' : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                      {entry.notes && (
                        <p className="mt-0.5 text-foreground/80">Obs.: {entry.notes}</p>
                      )}
                    </div>
                  )
                })}
                {entries.length === 0 && !absence && (
                  <p className="py-1 text-xs text-muted-foreground">Sem lançamento</p>
                )}
                {dayWarnings.map((warning) => (
                  <WarningLine key={`${warning.code}-${warning.message}`} warning={warning} />
                ))}
              </div>
            </li>
          )
        })}
      </ol>

      {weeklyWarnings.length > 0 && (
        <section className="space-y-1.5" aria-label="Alertas da semana">
          <p className="text-sm font-medium">Alertas da semana</p>
          {weeklyWarnings.map((warning) => (
            <WarningLine key={`${warning.code}-${warning.message}`} warning={warning} />
          ))}
        </section>
      )}
    </div>
  )
}

function WarningLine({ warning }: { warning: ScheduleWarning }) {
  const Icon = warning.severity === 'warning' ? AlertTriangle : Info
  return (
    <p
      className={cn(
        'flex gap-1.5 text-xs',
        warning.severity === 'warning' ? 'text-warning' : 'text-special',
      )}
    >
      <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>{warning.message}</span>
    </p>
  )
}
