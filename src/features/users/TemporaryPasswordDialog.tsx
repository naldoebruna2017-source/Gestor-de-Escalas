import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'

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
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { TemporaryPasswordInput } from '@/features/users/PasswordField'
import { useSetTemporaryPassword } from '@/features/users/queries'
import { toUserMessage } from '@/lib/errors'
import { temporaryPasswordSchema, type TemporaryPasswordForm } from '@/schemas/user.schema'
import type { UserWithEmployee } from '@/services/users.service'

export function TemporaryPasswordDialog({
  user,
  onOpenChange,
}: {
  user: UserWithEmployee | null
  onOpenChange: (open: boolean) => void
}) {
  const mutation = useSetTemporaryPassword()
  const form = useForm<TemporaryPasswordForm>({
    resolver: zodResolver(temporaryPasswordSchema),
    defaultValues: { temporaryPassword: '' },
  })

  useEffect(() => {
    if (user) form.reset({ temporaryPassword: '' })
  }, [user, form])

  async function onSubmit(values: TemporaryPasswordForm) {
    if (!user) return
    try {
      await mutation.mutateAsync({ userId: user.id, password: values.temporaryPassword })
      onOpenChange(false)
    } catch (error) {
      form.setError('root', { message: toUserMessage(error) })
    }
  }

  return (
    <Dialog open={user !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Definir senha temporária</DialogTitle>
          <DialogDescription>
            Para <strong className="text-foreground">{user?.full_name || user?.email}</strong>. A
            senha atual deixa de valer e a troca será exigida no próximo acesso.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="temporaryPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Senha temporária</FormLabel>
                  <FormControl>
                    <TemporaryPasswordInput value={field.value} onChange={field.onChange} />
                  </FormControl>
                  <FormDescription>Entregue a senha pessoalmente ao usuário.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormRootError message={form.formState.errors.root?.message} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                Definir senha
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
