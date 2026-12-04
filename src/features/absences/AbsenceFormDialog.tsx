import { useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { FileText, Loader2, Paperclip, X } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'

import { FormRootError } from '@/components/common/FormRootError'
import { DateInput } from '@/components/common/MaskedInputs'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { absenceTypeLabel } from '@/features/absences/absence-labels'
import { useSaveAbsence } from '@/features/absences/queries'
import { useEmployees } from '@/features/employees/queries'
import { ENTRY_CHIP_CLASSES } from '@/features/schedules/entry-styles'
import { toUserMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import {
  ABSENCE_TYPES,
  absenceSchema,
  type AbsenceFormInput,
  type AbsenceFormOutput,
} from '@/schemas/absence.schema'
import { validateDocument, type AbsenceWithEmployee } from '@/services/absences.service'
import { formatDate } from '@/utils/datetime'
import { compareText } from '@/utils/text'
import { diffDaysIso } from '@/utils/week'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  absence?: AbsenceWithEmployee | null
}

export function AbsenceFormDialog({ open, onOpenChange, absence }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open && (
          <AbsenceFormContent
            key={absence?.id ?? 'nova'}
            absence={absence ?? null}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function AbsenceFormContent({
  absence,
  onClose,
}: {
  absence: AbsenceWithEmployee | null
  onClose: () => void
}) {
  const save = useSaveAbsence()
  const employees = useEmployees()
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string>()

  const form = useForm<AbsenceFormInput, unknown, AbsenceFormOutput>({
    resolver: zodResolver(absenceSchema),
    defaultValues: {
      employeeId: absence?.employee_id ?? '',
      absenceType: absence?.absence_type ?? 'vacation',
      startDate: absence ? formatDate(absence.start_date) : '',
      endDate: absence ? formatDate(absence.end_date) : '',
      approveNow: true,
      reason: absence?.reason ?? '',
    },
  })

  const [absenceType, startDate, endDate] = useWatch({
    control: form.control,
    name: ['absenceType', 'startDate', 'endDate'],
  })

  const activeEmployees = useMemo(
    () =>
      (employees.data ?? [])
        .filter(
          (employee) => employee.status !== 'terminated' || employee.id === absence?.employee_id,
        )
        .sort((a, b) => compareText(a.full_name, b.full_name)),
    [employees.data, absence?.employee_id],
  )

  const parsedDays = useMemo(() => {
    const start = absenceSchema.shape.startDate.safeParse(startDate)
    const end = absenceSchema.shape.endDate.safeParse(endDate)
    if (!start.success || !end.success || end.data < start.data) return null
    return diffDaysIso(start.data, end.data) + 1
  }, [startDate, endDate])

  function handleFile(selected: File | null) {
    setFileError(undefined)
    if (!selected) {
      setFile(null)
      return
    }
    const problem = validateDocument(selected)
    if (problem) {
      setFileError(problem)
      setFile(null)
      return
    }
    setFile(selected)
  }

  async function onSubmit(values: AbsenceFormOutput) {
    const row = {
      employee_id: values.employeeId,
      absence_type: values.absenceType,
      start_date: values.startDate,
      end_date: values.endDate,
      reason: values.reason,
      ...(absence
        ? {}
        : { status: values.approveNow ? ('approved' as const) : ('pending' as const) }),
    }
    try {
      const result = await save.mutateAsync({
        id: absence?.id,
        row,
        file,
        current: absence ?? undefined,
      })
      if (result.documentError) {
        toast.warning(
          `Ausência salva, mas o comprovante não foi enviado: ${result.documentError} Anexe-o novamente pela edição.`,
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
        <DialogTitle>{absence ? 'Editar ausência' : 'Registrar ausência'}</DialogTitle>
        <DialogDescription>
          Férias, atestados, folgas, banco de horas e faltas por período.
        </DialogDescription>
      </DialogHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField
            control={form.control}
            name="employeeId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Funcionário</FormLabel>
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={Boolean(absence)}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {activeEmployees.map((employee) => (
                      <SelectItem key={employee.id} value={employee.id}>
                        {employee.full_name}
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
            name="absenceType"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tipo</FormLabel>
                <div
                  role="radiogroup"
                  aria-label="Tipo de ausência"
                  className="grid grid-cols-3 gap-1.5"
                >
                  {ABSENCE_TYPES.map((type) => (
                    <button
                      key={type}
                      type="button"
                      role="radio"
                      aria-checked={field.value === type}
                      onClick={() => field.onChange(type)}
                      className={cn(
                        'cursor-pointer rounded-md border px-2 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                        field.value === type
                          ? ENTRY_CHIP_CLASSES[type]
                          : 'text-muted-foreground hover:bg-accent',
                      )}
                    >
                      {absenceTypeLabel(type)}
                    </button>
                  ))}
                </div>
              </FormItem>
            )}
          />

          <div className="grid grid-cols-2 gap-3">
            {(['startDate', 'endDate'] as const).map((name) => (
              <FormField
                key={name}
                control={form.control}
                name={name}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{name === 'startDate' ? 'Início' : 'Término'}</FormLabel>
                    <FormControl>
                      <DateInput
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
          </div>
          {parsedDays !== null && (
            <p className="-mt-2 text-xs text-muted-foreground" aria-live="polite">
              {parsedDays} dia(s) corrido(s)
            </p>
          )}

          <FormField
            control={form.control}
            name="reason"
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

          <div className="space-y-2">
            <p className="text-sm font-medium">
              Comprovante {absenceType === 'medical_leave' ? '(atestado)' : '(opcional)'}
            </p>
            {absence?.document_path && !file && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <FileText className="size-3.5" aria-hidden /> Já existe um comprovante anexado;
                enviar outro o substitui.
              </p>
            )}
            {file ? (
              <div className="flex items-center justify-between gap-2 rounded-md border bg-background/40 px-3 py-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate">{file.name}</span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => handleFile(null)}
                  aria-label="Remover arquivo"
                >
                  <X aria-hidden />
                </Button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed px-3 py-3 text-sm text-muted-foreground transition-colors focus-within:ring-2 focus-within:ring-ring hover:bg-accent/40">
                <Paperclip className="size-4" aria-hidden />
                Selecionar PDF ou imagem (até 5 MB)
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(event) => handleFile(event.target.files?.[0] ?? null)}
                />
              </label>
            )}
            {fileError && <p className="text-sm text-destructive">{fileError}</p>}
          </div>

          {!absence && (
            <FormField
              control={form.control}
              name="approveNow"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <FormLabel>Registrar como aprovada</FormLabel>
                    <FormDescription>Desligue para deixar pendente de aprovação.</FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
          )}

          <FormRootError message={form.formState.errors.root?.message} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="animate-spin" aria-hidden />}
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  )
}
