import { useEffect, useMemo } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'

import { ColorPicker } from '@/components/common/ColorPicker'
import { FormRootError } from '@/components/common/FormRootError'
import { DateInput, DurationInput } from '@/components/common/MaskedInputs'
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
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import {
  EMPTY_EMPLOYEE_FORM,
  employeeToFormValues,
} from '@/features/employees/employee-form-values'
import { EMPLOYMENT_STATUS_META } from '@/features/employees/employee-labels'
import { useSaveEmployee } from '@/features/employees/queries'
import { useDepartments, usePositions } from '@/features/organization/queries'
import { useUsers } from '@/features/users/queries'
import { toUserMessage } from '@/lib/errors'
import {
  EMPLOYMENT_STATUSES,
  employeeSchema,
  type EmployeeFormInput,
  type EmployeeFormOutput,
} from '@/schemas/employee.schema'
import type { EmployeeWithRelations } from '@/services/employees.service'
import { compareText } from '@/utils/text'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  employee?: EmployeeWithRelations | null
  /** Estabelecimentos já cadastrados, sugeridos ao digitar. */
  establishmentSuggestions?: string[]
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
      {children}
    </h3>
  )
}

export function EmployeeFormDialog({
  open,
  onOpenChange,
  employee,
  establishmentSuggestions = [],
}: Props) {
  const save = useSaveEmployee()
  const departments = useDepartments()
  const positions = usePositions()
  const users = useUsers(open)

  const form = useForm<EmployeeFormInput, unknown, EmployeeFormOutput>({
    resolver: zodResolver(employeeSchema),
    defaultValues: EMPTY_EMPLOYEE_FORM,
  })

  const departmentId = useWatch({ control: form.control, name: 'departmentId' })
  const status = useWatch({ control: form.control, name: 'status' })

  useEffect(() => {
    if (open) form.reset(employee ? employeeToFormValues(employee) : EMPTY_EMPLOYEE_FORM)
  }, [open, employee, form])

  // Cargos compatíveis: sem setor ou do setor escolhido.
  const availablePositions = useMemo(
    () =>
      (positions.data ?? []).filter(
        (position) =>
          !position.department_id ||
          departmentId === 'none' ||
          position.department_id === departmentId,
      ),
    [positions.data, departmentId],
  )

  useEffect(() => {
    const positionId = form.getValues('positionId')
    if (
      positionId !== 'none' &&
      positions.data &&
      !availablePositions.some((p) => p.id === positionId)
    ) {
      form.setValue('positionId', 'none')
    }
  }, [availablePositions, positions.data, form])

  // Logins disponíveis: sem funcionário ativo vinculado (ou o atual).
  const linkableUsers = useMemo(
    () =>
      (users.data ?? [])
        .filter(
          (user) =>
            user.id === employee?.profile_id ||
            !user.employees.some((linked) => !linked.deleted_at),
        )
        .sort((a, b) => compareText(a.full_name || a.email || '', b.full_name || b.email || '')),
    [users.data, employee?.profile_id],
  )

  async function onSubmit(values: EmployeeFormOutput) {
    try {
      await save.mutateAsync({ id: employee?.id, values })
      onOpenChange(false)
    } catch (error) {
      form.setError('root', { message: toUserMessage(error) })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{employee ? 'Editar funcionário' : 'Novo funcionário'}</DialogTitle>
          <DialogDescription>Dados cadastrais e contratuais usados na escala.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <section className="space-y-4">
              <SectionTitle>Identificação</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="fullName"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>Nome completo</FormLabel>
                      <FormControl>
                        <Input autoComplete="off" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="displayName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Apelido (opcional)</FormLabel>
                      <FormControl>
                        <Input placeholder="Ex.: Joãozinho" {...field} />
                      </FormControl>
                      <FormDescription>Aparece ao lado do nome na escala.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="registrationCode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Matrícula (opcional)</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email (opcional)</FormLabel>
                      <FormControl>
                        <Input type="email" inputMode="email" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Telefone (opcional)</FormLabel>
                      <FormControl>
                        <Input type="tel" inputMode="tel" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </section>

            <Separator />

            <section className="space-y-4">
              <SectionTitle>Lotação e contrato</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="establishment"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>Estabelecimento (opcional)</FormLabel>
                      <FormControl>
                        <Input
                          autoComplete="off"
                          list="employee-establishments"
                          placeholder="Ex.: Tokyo Centro"
                          {...field}
                        />
                      </FormControl>
                      <datalist id="employee-establishments">
                        {establishmentSuggestions.map((name) => (
                          <option key={name} value={name} aria-label={name} />
                        ))}
                      </datalist>
                      <FormDescription>Unidade onde o funcionário trabalha.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="departmentId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Setor</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">Sem setor</SelectItem>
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
                  name="positionId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cargo</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">Sem cargo</SelectItem>
                          {availablePositions.map((position) => (
                            <SelectItem key={position.id} value={position.id}>
                              {position.name}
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
                  name="contractWeekly"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Carga semanal</FormLabel>
                      <FormControl>
                        <DurationInput
                          value={field.value}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          name={field.name}
                          ref={field.ref}
                        />
                      </FormControl>
                      <FormDescription>HH:MM — máximo 44:00.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Situação</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {EMPLOYMENT_STATUSES.map((value) => (
                            <SelectItem key={value} value={value}>
                              {EMPLOYMENT_STATUS_META[value].label}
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
                  name="hireDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Admissão (opcional)</FormLabel>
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
                {status === 'terminated' && (
                  <FormField
                    control={form.control}
                    name="terminationDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Desligamento</FormLabel>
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
                )}
              </div>
            </section>

            <Separator />

            <section className="space-y-4">
              <SectionTitle>Escala e acesso</SectionTitle>
              <FormField
                control={form.control}
                name="color"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cor na escala</FormLabel>
                    <FormControl>
                      <ColorPicker value={field.value} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="profileId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Login vinculado</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">Sem acesso ao sistema</SelectItem>
                        {linkableUsers.map((user) => (
                          <SelectItem key={user.id} value={user.id}>
                            {user.full_name || user.email} {user.email ? `· ${user.email}` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Novos logins são criados em Configurações → Usuários (administrador).
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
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
            </section>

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
