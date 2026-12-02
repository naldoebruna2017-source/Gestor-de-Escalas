import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, Save } from 'lucide-react'
import { useForm, type Control, type FieldPath } from 'react-hook-form'

import { DurationInput, TimeInput } from '@/components/common/MaskedInputs'
import { FormRootError } from '@/components/common/FormRootError'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { toFormValues } from '@/features/settings/business-settings-form-values'
import { useUpdateBusinessSettings } from '@/features/settings/use-business-settings'
import { WEEKDAYS } from '@/features/settings/weekdays'
import { toUserMessage } from '@/lib/errors'
import {
  businessSettingsSchema,
  type BusinessSettingsFormInput,
  type BusinessSettingsFormOutput,
} from '@/schemas/business-settings.schema'
import type { BusinessSettings } from '@/types/domain'

type DurationFieldName = Extract<
  FieldPath<BusinessSettingsFormInput>,
  | 'standardDaily'
  | 'maxDaily'
  | 'standardWeekly'
  | 'minRestBetweenShifts'
  | 'breakRequiredAfter'
  | 'minBreak'
>

function DurationFormField({
  control,
  name,
  label,
  hint,
}: {
  control: Control<BusinessSettingsFormInput, unknown, BusinessSettingsFormOutput>
  name: DurationFieldName
  label: string
  hint?: string
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <DurationInput
              value={String(field.value)}
              onChange={field.onChange}
              onBlur={field.onBlur}
              name={field.name}
              ref={field.ref}
            />
          </FormControl>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

export function BusinessSettingsForm({ settings }: { settings: BusinessSettings }) {
  const mutation = useUpdateBusinessSettings()
  const form = useForm<BusinessSettingsFormInput, unknown, BusinessSettingsFormOutput>({
    resolver: zodResolver(businessSettingsSchema),
    defaultValues: toFormValues(settings),
  })

  useEffect(() => {
    form.reset(toFormValues(settings))
  }, [settings, form])

  async function onSubmit(values: BusinessSettingsFormOutput) {
    try {
      await mutation.mutateAsync(values)
    } catch (error) {
      form.setError('root', { message: toUserMessage(error) })
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="gap-4">
            <CardHeader>
              <CardTitle>Estabelecimento</CardTitle>
              <CardDescription>Identificação e calendário.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField
                control={form.control}
                name="businessName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nome</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="weekStartsOn"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Início da semana da escala</FormLabel>
                    <Select
                      value={String(field.value)}
                      onValueChange={(value) => field.onChange(Number(value))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {WEEKDAYS.map((day, index) => (
                          <SelectItem key={day} value={String(index)}>
                            {day}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="rounded-md border bg-background/40 px-3 py-2 text-sm">
                <span className="text-muted-foreground">Fuso horário: </span>
                {settings.timezone}
              </div>
            </CardContent>
          </Card>

          <Card className="gap-4">
            <CardHeader>
              <CardTitle>Período noturno</CardTitle>
              <CardDescription>Base para o adicional noturno (CLT art. 73).</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {(['nightPeriodStart', 'nightPeriodEnd'] as const).map((name) => (
                <FormField
                  key={name}
                  control={form.control}
                  name={name}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{name === 'nightPeriodStart' ? 'Início' : 'Término'}</FormLabel>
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
            </CardContent>
          </Card>
        </div>

        <Card className="gap-4">
          <CardHeader>
            <CardTitle>Jornada de trabalho</CardTitle>
            <CardDescription>
              Limites usados para alertas na montagem da escala. Formato HH:MM.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DurationFormField
              control={form.control}
              name="standardDaily"
              label="Jornada diária padrão"
            />
            <DurationFormField
              control={form.control}
              name="maxDaily"
              label="Limite diário"
              hint="Inclui horas extras (art. 59)."
            />
            <DurationFormField
              control={form.control}
              name="standardWeekly"
              label="Jornada semanal"
            />
            <DurationFormField
              control={form.control}
              name="minRestBetweenShifts"
              label="Descanso entre jornadas"
              hint="Art. 66: mínimo 11h."
            />
            <DurationFormField
              control={form.control}
              name="breakRequiredAfter"
              label="Intervalo obrigatório após"
              hint="Art. 71: jornadas acima de 6h."
            />
            <DurationFormField control={form.control} name="minBreak" label="Intervalo mínimo" />
          </CardContent>
        </Card>

        <FormRootError message={form.formState.errors.root?.message} />
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={!form.formState.isDirty || form.formState.isSubmitting}
            onClick={() => form.reset(toFormValues(settings))}
          >
            Descartar
          </Button>
          <Button type="submit" disabled={!form.formState.isDirty || form.formState.isSubmitting}>
            {form.formState.isSubmitting ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <Save aria-hidden />
            )}
            Salvar alterações
          </Button>
        </div>
      </form>
    </Form>
  )
}
