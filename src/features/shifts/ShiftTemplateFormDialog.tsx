import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, Moon } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'

import { ColorPicker } from '@/components/common/ColorPicker'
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
import { useDepartments } from '@/features/organization/queries'
import { useBusinessSettings } from '@/features/settings/use-business-settings'
import { useSaveShiftTemplate } from '@/features/shifts/queries'
import { computeShiftMetrics } from '@/features/shifts/shift-metrics'
import { toUserMessage } from '@/lib/errors'
import {
  shiftTemplateSchema,
  type ShiftTemplateFormInput,
  type ShiftTemplateFormOutput,
} from '@/schemas/shift-template.schema'
import type { ShiftTemplateWithDepartment } from '@/services/shift-templates.service'
import { formatDuration, formatTime } from '@/utils/datetime'

const EMPTY: ShiftTemplateFormInput = {
  name: '',
  code: '',
  startTime: '',
  endTime: '',
  breakMinutes: 60,
  isSpecial: false,
  isActive: true,
  color: '',
  departmentId: 'none',
}

function toFormValues(template: ShiftTemplateWithDepartment): ShiftTemplateFormInput {
  return {
    name: template.name,
    code: template.code ?? '',
    startTime: formatTime(template.start_time),
    endTime: formatTime(template.end_time),
    breakMinutes: template.break_minutes,
    isSpecial: template.is_special,
    isActive: template.is_active,
    color: template.color ?? '',
    departmentId: template.department_id ?? 'none',
  }
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  template?: ShiftTemplateWithDepartment | null
}

export function ShiftTemplateFormDialog({ open, onOpenChange, template }: Props) {
  const save = useSaveShiftTemplate()
  const departments = useDepartments()
  const settings = useBusinessSettings()
  const form = useForm<ShiftTemplateFormInput, unknown, ShiftTemplateFormOutput>({
    resolver: zodResolver(shiftTemplateSchema),
    defaultValues: EMPTY,
  })

  useEffect(() => {
    if (open) form.reset(template ? toFormValues(template) : EMPTY)
  }, [open, template, form])

  const [startTime, endTime, breakMinutes] = useWatch({
    control: form.control,
    name: ['startTime', 'endTime', 'breakMinutes'],
  })
  const metrics = computeShiftMetrics(
    startTime,
    endTime,
    Number(breakMinutes),
    settings.data
      ? { start: settings.data.night_period_start, end: settings.data.night_period_end }
      : undefined,
  )

  async function onSubmit(values: ShiftTemplateFormOutput) {
    try {
      await save.mutateAsync({ id: template?.id, values })
      onOpenChange(false)
    } catch (error) {
      form.setError('root', { message: toUserMessage(error) })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{template ? 'Editar turno' : 'Novo turno'}</DialogTitle>
          <DialogDescription>
            Modelo reutilizável na escala. Término menor que o início indica que o turno atravessa a
            meia-noite.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nome</FormLabel>
                    <FormControl>
                      <Input placeholder="Ex.: Noite" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="code"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Sigla</FormLabel>
                    <FormControl>
                      <Input placeholder="N1" maxLength={10} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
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
                  <FormItem className="col-span-2 sm:col-span-1">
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
              className="grid grid-cols-2 gap-2 rounded-lg border bg-background/40 p-3 text-sm sm:grid-cols-4"
              aria-live="polite"
            >
              <Metric
                label="Duração"
                value={metrics ? formatDuration(metrics.grossMinutes) : '—'}
              />
              <Metric label="Líquida" value={metrics ? formatDuration(metrics.netMinutes) : '—'} />
              <Metric
                label="Noturnas"
                value={metrics ? formatDuration(metrics.nightMinutes) : '—'}
              />
              <div>
                <p className="text-xs text-muted-foreground">Meia-noite</p>
                <p className="flex items-center gap-1 font-medium">
                  {metrics?.overnight ? (
                    <>
                      <Moon className="size-3.5 text-special" aria-hidden /> Atravessa
                    </>
                  ) : metrics ? (
                    'Não'
                  ) : (
                    '—'
                  )}
                </p>
              </div>
            </div>

            <FormField
              control={form.control}
              name="departmentId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Setor</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">Todos os setores</SelectItem>
                      {departments.data?.map((department) => (
                        <SelectItem key={department.id} value={department.id}>
                          {department.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="color"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cor</FormLabel>
                  <FormControl>
                    <ColorPicker value={field.value} onChange={field.onChange} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="isSpecial"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between gap-3 rounded-lg border p-3">
                    <div className="space-y-0.5">
                      <FormLabel>Horário especial</FormLabel>
                      <FormDescription>Destacado em azul na escala.</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between gap-3 rounded-lg border p-3">
                    <div className="space-y-0.5">
                      <FormLabel>Disponível</FormLabel>
                      <FormDescription>Aparece ao montar a escala.</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />
            </div>

            <FormRootError message={form.formState.errors.root?.message} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium tabular-nums">{value}</p>
    </div>
  )
}
