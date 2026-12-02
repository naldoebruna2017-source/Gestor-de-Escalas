import { useEffect, useMemo } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { KeyRound, Loader2, Mail } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'

import { FormRootError } from '@/components/common/FormRootError'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
import { useEmployees } from '@/features/employees/queries'
import { TemporaryPasswordInput } from '@/features/users/PasswordField'
import { useCreateUser } from '@/features/users/queries'
import { toUserMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import {
  APP_ROLES,
  createUserSchema,
  type CreateUserFormInput,
  type CreateUserFormOutput,
} from '@/schemas/user.schema'
import { compareText } from '@/utils/text'
import { ROLE_LABELS } from '@/utils/schedule'

const DEFAULTS: CreateUserFormInput = {
  mode: 'invite',
  fullName: '',
  email: '',
  role: 'employee',
  employeeId: 'none',
  temporaryPassword: '',
}

export function CreateUserDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const create = useCreateUser()
  const employees = useEmployees()
  const form = useForm<CreateUserFormInput, unknown, CreateUserFormOutput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: DEFAULTS,
  })
  const mode = useWatch({ control: form.control, name: 'mode' })

  useEffect(() => {
    if (open) form.reset(DEFAULTS)
  }, [open, form])

  const linkableEmployees = useMemo(
    () =>
      (employees.data ?? [])
        .filter((employee) => !employee.profile_id && employee.status !== 'terminated')
        .sort((a, b) => compareText(a.full_name, b.full_name)),
    [employees.data],
  )

  function handleEmployeeChange(employeeId: string, onChange: (value: string) => void) {
    onChange(employeeId)
    // Facilita o preenchimento a partir do cadastro do funcionário.
    const employee = linkableEmployees.find((item) => item.id === employeeId)
    if (employee) {
      if (!form.getValues('fullName')) form.setValue('fullName', employee.full_name)
      if (!form.getValues('email') && employee.email) form.setValue('email', employee.email)
    }
  }

  async function onSubmit(values: CreateUserFormOutput) {
    try {
      await create.mutateAsync(values)
      onOpenChange(false)
    } catch (error) {
      form.setError('root', { message: toUserMessage(error) })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Novo acesso</DialogTitle>
          <DialogDescription>
            Crie o login de um gerente ou funcionário. Senhas nunca são armazenadas pelo sistema —
            são gerenciadas pelo Supabase Auth.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="mode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Forma de acesso</FormLabel>
                  <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
                    {(
                      [
                        {
                          value: 'invite',
                          icon: Mail,
                          title: 'Convite por email',
                          text: 'A pessoa define a própria senha pelo link.',
                        },
                        {
                          value: 'password',
                          icon: KeyRound,
                          title: 'Senha temporária',
                          text: 'Você entrega a senha; a troca é exigida no 1º acesso.',
                        },
                      ] as const
                    ).map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={field.value === option.value}
                        aria-label={option.title}
                        onClick={() => field.onChange(option.value)}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                          field.value === option.value && 'border-special/60 bg-special-muted',
                        )}
                      >
                        <option.icon className="mt-0.5 size-4 shrink-0 text-special" aria-hidden />
                        <span>
                          <span className="block text-sm font-medium">{option.title}</span>
                          <span className="block text-xs text-muted-foreground">{option.text}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </FormItem>
              )}
            />

            {mode === 'invite' && (
              <Alert variant="info">
                <Mail aria-hidden />
                <AlertDescription>
                  O envio de convites exige SMTP configurado no Supabase. Sem SMTP próprio, use a
                  senha temporária.
                </AlertDescription>
              </Alert>
            )}

            <FormField
              control={form.control}
              name="employeeId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Funcionário vinculado</FormLabel>
                  <Select
                    value={field.value}
                    onValueChange={(value) => handleEmployeeChange(value, field.onChange)}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">Nenhum (ex.: administrador externo)</SelectItem>
                      {linkableEmployees.map((employee) => (
                        <SelectItem key={employee.id} value={employee.id}>
                          {employee.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    O funcionário poderá ver a própria escala publicada com este login.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="fullName"
                render={({ field }) => (
                  <FormItem>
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
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" inputMode="email" autoComplete="off" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Papel</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {APP_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {ROLE_LABELS[role]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {mode === 'password' && (
              <FormField
                control={form.control}
                name="temporaryPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Senha temporária</FormLabel>
                    <FormControl>
                      <TemporaryPasswordInput value={field.value} onChange={field.onChange} />
                    </FormControl>
                    <FormDescription>
                      Mínimo de 10 caracteres com maiúsculas, minúsculas e números. Entregue-a
                      pessoalmente.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormRootError message={form.formState.errors.root?.message} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                {mode === 'invite' ? 'Enviar convite' : 'Criar acesso'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
