import { useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { FormRootError } from '@/components/common/FormRootError'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Form } from '@/components/ui/form'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MAX_IMPORT_ROWS } from '@/features/schedule-import/layouts'
import { buildBulkPayload } from '@/features/schedules/bulk-entries'
import { EmployeePicker } from '@/features/schedules/EmployeePicker'
import { EntryFields } from '@/features/schedules/EntryFields'
import { useBulkEntries } from '@/features/schedules/queries'
import { toUserMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import {
  scheduleEntrySchema,
  toEntryFields,
  type ScheduleEntryFormInput,
  type ScheduleEntryFormOutput,
} from '@/schemas/schedule-entry.schema'
import type { EmployeeWithRelations } from '@/services/employees.service'
import type { ImportMode } from '@/services/schedule-import.service'
import type { ShiftTemplateWithDepartment } from '@/services/shift-templates.service'
import { formatDate, formatWeekday } from '@/utils/datetime'
import { formatDayMonth, formatWeekRange } from '@/utils/week'

type BulkEntryDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Funcionários exibidos na escala da semana. */
  employees: EmployeeWithRelations[]
  dates: string[]
  templates: ShiftTemplateWithDepartment[]
  nightPeriod?: { start: string; end: string }
}

/**
 * Lançamento em massa: marca funcionários e dias e grava o mesmo lançamento
 * para todos de uma vez (tudo ou nada; dias já lançados são mantidos ou
 * substituídos, conforme a escolha).
 */
export function BulkEntryDialog({ open, onOpenChange, ...rest }: BulkEntryDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        {/* Remonta a cada abertura: começa sempre sem seleção. */}
        {open && <BulkEntryContent onClose={() => onOpenChange(false)} {...rest} />}
      </DialogContent>
    </Dialog>
  )
}

const DEFAULTS: ScheduleEntryFormInput = {
  entryType: 'work',
  shiftTemplateId: 'none',
  startTime: '',
  endTime: '',
  breakMinutes: 60,
  isSpecial: false,
  notes: '',
  repeatDates: [],
}

function BulkEntryContent({
  employees,
  dates,
  templates,
  nightPeriod,
  onClose,
}: Omit<BulkEntryDialogProps, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const bulk = useBulkEntries()
  const [selectedEmployees, setSelectedEmployees] = useState<Set<string>>(new Set())
  const [selectedDates, setSelectedDates] = useState<Set<string>>(new Set())
  const [mode, setMode] = useState<ImportMode>('fill')

  const form = useForm<ScheduleEntryFormInput, unknown, ScheduleEntryFormOutput>({
    resolver: zodResolver(scheduleEntrySchema),
    defaultValues: DEFAULTS,
  })

  // Com vários funcionários (setores diferentes) todos os modelos ativos são oferecidos.
  const activeTemplates = useMemo(
    () => templates.filter((template) => template.is_active && !template.deleted_at),
    [templates],
  )

  function toggle<T>(set: Set<T>, values: T[], on: boolean): Set<T> {
    const next = new Set(set)
    for (const value of values) {
      if (on) next.add(value)
      else next.delete(value)
    }
    return next
  }

  const chosenEmployees = employees.filter((employee) => selectedEmployees.has(employee.id))
  const chosenDates = dates.filter((date) => selectedDates.has(date))
  const total = chosenEmployees.length * chosenDates.length

  async function onSubmit(values: ScheduleEntryFormOutput) {
    if (chosenEmployees.length === 0 || chosenDates.length === 0) {
      form.setError('root', { message: 'Marque ao menos um funcionário e um dia.' })
      return
    }
    const { items, outsideContract } = buildBulkPayload(
      chosenEmployees,
      chosenDates,
      toEntryFields(values),
    )
    if (items.length === 0) {
      form.setError('root', {
        message: 'Nenhum dos dias marcados está dentro do contrato dos funcionários escolhidos.',
      })
      return
    }
    if (items.length > MAX_IMPORT_ROWS) {
      form.setError('root', { message: `Lance no máximo ${MAX_IMPORT_ROWS} dias por vez.` })
      return
    }
    try {
      await bulk.mutateAsync({ items, mode })
      if (outsideContract.length > 0) {
        toast.warning(
          `${outsideContract.length} dia(s) fora do contrato (antes da admissão ou após o desligamento) não foram lançados.`,
        )
      }
      onClose()
    } catch (error) {
      form.setError('root', { message: toUserMessage(error) })
    }
  }

  const submitting = form.formState.isSubmitting
  return (
    <>
      <DialogHeader>
        <DialogTitle>Lançar em massa</DialogTitle>
        <DialogDescription>
          {dates.length > 0
            ? `Semana de ${formatWeekRange(dates[0] as string, dates.at(-1) as string)}. `
            : ''}
          Marque os funcionários e os dias e preencha o lançamento uma única vez.
        </DialogDescription>
      </DialogHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <EmployeePicker
            label="Funcionários"
            employees={employees}
            selected={selectedEmployees}
            onChange={setSelectedEmployees}
          />

          <section className="space-y-2" aria-labelledby="bulk-days">
            <div className="flex items-center justify-between gap-2">
              <p id="bulk-days" className="text-sm font-medium">
                Dias
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setSelectedDates(selectedDates.size === dates.length ? new Set() : new Set(dates))
                }
              >
                {selectedDates.size === dates.length ? 'Desmarcar todos' : 'Todos os dias'}
              </Button>
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7" role="group" aria-label="Dias">
              {dates.map((date) => {
                const selected = selectedDates.has(date)
                return (
                  <button
                    key={date}
                    type="button"
                    aria-pressed={selected}
                    aria-label={formatDate(date)}
                    onClick={() => setSelectedDates(toggle(selectedDates, [date], !selected))}
                    className={cn(
                      'flex cursor-pointer flex-col items-center rounded-md border px-1 py-1.5 text-xs tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      selected
                        ? 'border-special/60 bg-special-muted text-foreground'
                        : 'text-muted-foreground hover:bg-accent',
                    )}
                  >
                    <span className="capitalize">{formatWeekday(date, 'short')}</span>
                    <span className="font-medium">{formatDayMonth(date)}</span>
                  </button>
                )
              })}
            </div>
          </section>

          <EntryFields form={form} templates={activeTemplates} nightPeriod={nightPeriod} />

          <div className="space-y-1.5">
            <Label htmlFor="bulk-mode">Dias que já têm lançamento</Label>
            <Select value={mode} onValueChange={(value) => setMode(value as ImportMode)}>
              <SelectTrigger id="bulk-mode" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="fill">Manter o que já está lançado</SelectItem>
                <SelectItem value="replace">Substituir pelo novo lançamento</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <p className="text-xs text-muted-foreground" aria-live="polite">
            {total > 0
              ? `${chosenEmployees.length} funcionário(s) × ${chosenDates.length} dia(s). Tudo é gravado junto no rascunho: se houver conflito, nada é gravado e o funcionário é indicado.`
              : 'Nada é gravado até você confirmar. A publicação continua separada.'}
          </p>

          <FormRootError message={form.formState.errors.root?.message} />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting || total === 0}>
              {submitting && <Loader2 className="animate-spin" aria-hidden />}
              {total > 0 ? `Lançar ${total}` : 'Lançar'}
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  )
}
