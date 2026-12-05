import { useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, Moon, Trash2 } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'

import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { FormRootError } from '@/components/common/FormRootError'
import { TimeInput } from '@/components/common/MaskedInputs'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ENTRY_CHIP_CLASSES } from '@/features/schedules/entry-styles'
import { useCreateEntries, useDeleteEntry, useUpdateEntry } from '@/features/schedules/queries'
import { computeShiftMetrics } from '@/features/shifts/shift-metrics'
import { toUserMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import {
  ENTRY_TYPES,
  scheduleEntrySchema,
  toEntryFields,
  type ScheduleEntryFormInput,
  type ScheduleEntryFormOutput,
} from '@/schemas/schedule-entry.schema'
import type { EmployeeWithRelations } from '@/services/employees.service'
import type { ScheduleEntry, SchedulePeriod } from '@/services/schedules.service'
import type { ShiftTemplateWithDepartment } from '@/services/shift-templates.service'
import { capitalize, formatDate, formatDuration, formatTime, formatWeekday } from '@/utils/datetime'
import { ENTRY_TYPE_META } from '@/utils/schedule'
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
  onClose,
}: Omit<EntryEditorDialogProps, 'target'> & { target: EditorTarget }) {
  const { employee, date, entry } = target
  const isEdit = Boolean(entry)
  const createEntries = useCreateEntries()
  const updateEntry = useUpdateEntry()
  const deleteEntry = useDeleteEntry()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const form = useForm<ScheduleEntryFormInput, unknown, ScheduleEntryFormOutput>({
    resolver: zodResolver(scheduleEntrySchema),
    defaultValues: defaultValues(entry),
  })

  const [entryType, startTime, endTime, breakMinutes, repeatDates] = useWatch({
    control: form.control,
    name: ['entryType', 'startTime', 'endTime', 'breakMinutes', 'repeatDates'],
  })
  const isWork = entryType === 'work'
  const metrics = isWork
    ? computeShiftMetrics(startTime, endTime, Number(breakMinutes), nightPeriod)
    : null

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

  function applyTemplate(templateId: string) {
    form.setValue('shiftTemplateId', templateId, { shouldDirty: true })
    const template = templates.find((item) => item.id === templateId)
    if (!template) return
    form.setValue('startTime', formatTime(template.start_time), { shouldValidate: true })
    form.setValue('endTime', formatTime(template.end_time), { shouldValidate: true })
    form.setValue('breakMinutes', template.break_minutes, { shouldValidate: true })
    form.setValue('isSpecial', template.is_special)
  }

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
        await createEntries.mutateAsync(
          targetDates.map((workDate) => ({
            period_id: period.id,
            employee_id: employee.id,
            work_date: workDate,
            ...fields,
          })),
        )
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
          <FormField
            control={form.control}
            name="entryType"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tipo</FormLabel>
                <div
                  role="radiogroup"
                  aria-label="Tipo de lançamento"
                  className="grid grid-cols-3 gap-1.5"
                >
                  {ENTRY_TYPES.map((type, index) => {
                    const selected = field.value === type
                    // Último botão sozinho na linha ocupa a largura toda.
                    const fillRow = index === ENTRY_TYPES.length - 1 && ENTRY_TYPES.length % 3 === 1
                    return (
                      <button
                        key={type}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => field.onChange(type)}
                        className={cn(
                          'cursor-pointer rounded-md border px-2 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                          fillRow && 'col-span-3',
                          selected
                            ? ENTRY_CHIP_CLASSES[type]
                            : 'text-muted-foreground hover:bg-accent',
                        )}
                      >
                        {ENTRY_TYPE_META[type].label}
                      </button>
                    )
                  })}
                </div>
              </FormItem>
            )}
          />

          {isWork && (
            <>
              <FormField
                control={form.control}
                name="shiftTemplateId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Modelo de turno</FormLabel>
                    <Select value={field.value} onValueChange={applyTemplate}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">Horário personalizado</SelectItem>
                        {availableTemplates.map((template) => (
                          <SelectItem key={template.id} value={template.id}>
                            {template.name} · {formatTime(template.start_time)}–
                            {formatTime(template.end_time)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Preenche os horários; você ainda pode ajustá-los.
                    </FormDescription>
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-3 gap-3">
                {(['startTime', 'endTime'] as const).map((name) => (
                  <FormField
                    key={name}
                    control={form.control}
                    name={name}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{name === 'startTime' ? 'Início' : 'Término'}</FormLabel>
                        <FormControl>
                          <TimeInput
                            value={field.value}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            name={field.name}
                            ref={field.ref}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
                <FormField
                  control={form.control}
                  name="breakMinutes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Intervalo (min)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={240}
                          step={5}
                          name={field.name}
                          ref={field.ref}
                          onBlur={field.onBlur}
                          value={String(field.value ?? '')}
                          onChange={(event) => field.onChange(event.target.value)}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div
                className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border bg-background/40 px-3 py-2 text-xs"
                aria-live="polite"
              >
                {metrics ? (
                  <>
                    <span>
                      Líquida:{' '}
                      <strong className="tabular-nums">{formatDuration(metrics.netMinutes)}</strong>
                    </span>
                    <span className="text-muted-foreground">
                      Bruta: {formatDuration(metrics.grossMinutes)}
                    </span>
                    {metrics.nightMinutes > 0 && (
                      <span className="text-muted-foreground">
                        Noturnas: {formatDuration(metrics.nightMinutes)}
                      </span>
                    )}
                    {metrics.overnight && (
                      <span className="inline-flex items-center gap-1 text-special">
                        <Moon className="size-3" aria-hidden /> Termina no dia seguinte
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-muted-foreground">Informe início e término (HH:MM).</span>
                )}
              </div>

              <FormField
                control={form.control}
                name="isSpecial"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between gap-3 rounded-lg border p-3">
                    <div className="space-y-0.5">
                      <FormLabel>Horário especial</FormLabel>
                      <FormDescription>
                        Destacado em azul (eventos, cobertura extra).
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />
            </>
          )}

          <FormField
            control={form.control}
            name="notes"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Observações (opcional)</FormLabel>
                <FormControl>
                  <Textarea rows={2} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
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
