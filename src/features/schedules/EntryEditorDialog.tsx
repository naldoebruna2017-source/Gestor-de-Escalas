import { useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, Trash2, UsersRound } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/common/ConfirmDialog'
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
import { buildBulkPayload } from '@/features/schedules/bulk-entries'
import { EmployeePicker } from '@/features/schedules/EmployeePicker'
import { EntryFields } from '@/features/schedules/EntryFields'
import { useCreateEntries, useDeleteEntry, useUpdateEntry } from '@/features/schedules/queries'
import { toUserMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import {
  scheduleEntrySchema,
  toEntryFields,
  type ScheduleEntryFormInput,
  type ScheduleEntryFormOutput,
} from '@/schemas/schedule-entry.schema'
import type { EmployeeWithRelations } from '@/services/employees.service'
import type { ScheduleEntry, SchedulePeriod } from '@/services/schedules.service'
import type { ShiftTemplateWithDepartment } from '@/services/shift-templates.service'
import { capitalize, formatDate, formatTime, formatWeekday } from '@/utils/datetime'
import { formatDayMonth } from '@/utils/week'

export type EditorTarget = {
  employee: EmployeeWithRelations
  date: string
  entry?: ScheduleEntry
}

type EntryEditorDialogProps = {
  target: EditorTarget | null
  period: SchedulePeriod
  dates: string[]
  templates: ShiftTemplateWithDepartment[]
  /** Período noturno configurado (prévia de horas noturnas). */
  nightPeriod?: { start: string; end: string }
  /** Funcionários da escala, para lançar o mesmo horário em outros (lançamento em massa). */
  employees?: EmployeeWithRelations[]
  onClose: () => void
}

export function EntryEditorDialog({ target, onClose, ...rest }: EntryEditorDialogProps) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        {/* Remonta a cada alvo: o formulário sempre começa com os dados corretos. */}
        {target && (
          <EntryEditorContent
            key={`${target.employee.id}|${target.date}|${target.entry?.id ?? 'novo'}`}
            target={target}
            onClose={onClose}
            {...rest}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function defaultValues(entry?: ScheduleEntry): ScheduleEntryFormInput {
  if (!entry) {
    return {
      entryType: 'work',
      shiftTemplateId: 'none',
      startTime: '',
      endTime: '',
      breakMinutes: 60,
      isSpecial: false,
      notes: '',
      repeatDates: [],
    }
  }
  return {
    entryType: entry.entry_type,
    shiftTemplateId: entry.shift_template_id ?? 'none',
    startTime: entry.start_time ? formatTime(entry.start_time) : '',
    endTime: entry.end_time ? formatTime(entry.end_time) : '',
    breakMinutes: entry.break_minutes,
    isSpecial: entry.is_special,
    notes: entry.notes ?? '',
    repeatDates: [],
  }
}

function EntryEditorContent({
  target,
  period,
  dates,
  templates,
  nightPeriod,
  employees = [],
  onClose,
}: Omit<EntryEditorDialogProps, 'target'> & { target: EditorTarget }) {
  const { employee, date, entry } = target
  const isEdit = Boolean(entry)
  const createEntries = useCreateEntries()
  const updateEntry = useUpdateEntry()
  const deleteEntry = useDeleteEntry()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [otherEmployeeIds, setOtherEmployeeIds] = useState<Set<string>>(new Set())
  const otherEmployees = employees.filter(
    (item) => item.id !== employee.id && otherEmployeeIds.has(item.id),
  )

  const form = useForm<ScheduleEntryFormInput, unknown, ScheduleEntryFormOutput>({
    resolver: zodResolver(scheduleEntrySchema),
    defaultValues: defaultValues(entry),
  })

  const repeatDates = useWatch({ control: form.control, name: 'repeatDates' })
  // Modelos aplicáveis: ativos e do setor do funcionário (ou de todos os setores).
  const availableTemplates = useMemo(
    () =>
      templates.filter(
        (template) =>
          (template.is_active &&
            !template.deleted_at &&
            (!template.department_id || template.department_id === employee.department_id)) ||
          template.id === entry?.shift_template_id,
      ),
    [templates, employee.department_id, entry?.shift_template_id],
  )
  // Lançando para outros funcionários (setores diversos): todos os modelos ativos.
  const offeredTemplates = useMemo(
    () =>
      otherEmployees.length > 0
        ? templates.filter((template) => template.is_active && !template.deleted_at)
        : availableTemplates,
    [otherEmployees.length, templates, availableTemplates],
  )

  function toggleRepeat(day: string) {
    const current = form.getValues('repeatDates')
    form.setValue(
      'repeatDates',
      current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort(),
    )
  }

  async function onSubmit(values: ScheduleEntryFormOutput) {
    try {
      const fields = toEntryFields(values)
      if (entry) {
        await updateEntry.mutateAsync({ id: entry.id, patch: fields })
      } else {
        const targetDates = [date, ...values.repeatDates.filter((day) => day !== date)]
        // Funcionário do lançamento + os marcados em "Lançar em massa"; dias fora do
        // contrato de cada um ficam de fora (o banco também os recusaria).
        const { items, outsideContract } = buildBulkPayload(
          [employee, ...otherEmployees],
          targetDates,
          fields,
        )
        if (items.length === 0) {
          form.setError('root', { message: 'Os dias escolhidos estão fora do contrato.' })
          return
        }
        await createEntries.mutateAsync(
          items.map((item) => ({
            period_id: period.id,
            employee_id: item.employee_id,
            work_date: item.work_date,
            ...fields,
          })),
        )
        if (outsideContract.length > 0) {
          toast.warning(
            `${outsideContract.length} dia(s) fora do contrato (antes da admissão ou após o desligamento) não foram lançados.`,
          )
        }
      }
      onClose()
    } catch (error) {
      form.setError('root', { message: toUserMessage(error) })
    }
  }

  const otherDates = dates.filter((day) => day !== date)
  const submitting = form.formState.isSubmitting

  return (
    <>
      <DialogHeader>
        <DialogTitle>{isEdit ? 'Editar lançamento' : 'Novo lançamento'}</DialogTitle>
        <DialogDescription>
          <span className="font-medium text-foreground">{employee.full_name}</span> ·{' '}
          {capitalize(formatWeekday(date))}, {formatDate(date)}
        </DialogDescription>
      </DialogHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <EntryFields
            form={form}
            templates={offeredTemplates}
            nightPeriod={nightPeriod}
            afterTemplate={
              !isEdit && employees.length > 1 ? (
                <div className="space-y-3 rounded-lg border border-dashed p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">Lançar em massa</p>
                      <p className="text-xs text-muted-foreground">
                        {otherEmployees.length > 0
                          ? `Também para ${otherEmployees.length} outro(s) funcionário(s).`
                          : 'Lance o mesmo horário para outros funcionários.'}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-expanded={bulkOpen}
                      onClick={() => setBulkOpen((open) => !open)}
                    >
                      <UsersRound aria-hidden />
                      {bulkOpen ? 'Ocultar' : 'Lançar em massa'}
                    </Button>
                  </div>
                  {bulkOpen && (
                    <EmployeePicker
                      label="Outros funcionários"
                      employees={employees.filter((item) => item.id !== employee.id)}
                      selected={otherEmployeeIds}
                      onChange={setOtherEmployeeIds}
                    />
                  )}
                </div>
              ) : undefined
            }
          />

          {!isEdit && otherDates.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Aplicar também em</p>
              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Repetir em outros dias"
              >
                {otherDates.map((day) => {
                  const selected = repeatDates.includes(day)
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleRepeat(day)}
                      className={cn(
                        'cursor-pointer rounded-md border px-2 py-1 text-xs tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                        selected
                          ? 'border-special/60 bg-special-muted text-foreground'
                          : 'text-muted-foreground hover:bg-accent',
                      )}
                    >
                      <span className="capitalize">{formatWeekday(day, 'short')}</span>{' '}
                      {formatDayMonth(day)}
                    </button>
                  )
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                Todos os dias são salvos juntos: se algum tiver conflito, nada é gravado.
              </p>
            </div>
          )}

          <FormRootError message={form.formState.errors.root?.message} />

          <DialogFooter className="sm:justify-between">
            {isEdit ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 aria-hidden />
                Remover
              </Button>
            ) : (
              <span />
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="animate-spin" aria-hidden />}
                {isEdit
                  ? 'Salvar'
                  : otherEmployees.length > 0
                    ? `Adicionar ${(otherEmployees.length + 1) * (repeatDates.length + 1)} lançamentos`
                    : repeatDates.length > 0
                      ? `Adicionar em ${repeatDates.length + 1} dias`
                      : 'Adicionar'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </Form>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Remover lançamento?"
        description={
          <p>
            O lançamento de <strong className="text-foreground">{employee.full_name}</strong> em{' '}
            {formatDate(date)} será removido do rascunho. A alteração fica registrada no histórico.
          </p>
        }
        confirmLabel="Remover"
        destructive
        onConfirm={async () => {
          if (!entry) return
          await deleteEntry.mutateAsync(entry.id)
          onClose()
        }}
      />
    </>
  )
}
