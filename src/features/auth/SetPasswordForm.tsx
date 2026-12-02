import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { KeyRound, Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { FormRootError } from '@/components/common/FormRootError'
import { Button } from '@/components/ui/button'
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
import { useAuth } from '@/features/auth/use-auth'
import { queryKeys } from '@/lib/query-keys'
import { setPasswordSchema, type SetPasswordForm as SetPasswordValues } from '@/schemas/user.schema'
import { updatePassword } from '@/services/auth.service'

/** Formulário de definição de senha do usuário autenticado. */
export function SetPasswordForm({ onSuccess }: { onSuccess?: () => void }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const form = useForm<SetPasswordValues>({
    resolver: zodResolver(setPasswordSchema),
    defaultValues: { password: '', confirmation: '' },
  })

  async function onSubmit(values: SetPasswordValues) {
    if (!user) return
    try {
      await updatePassword(user.id, values.password)
      await queryClient.invalidateQueries({ queryKey: queryKeys.profile(user.id) })
      toast.success('Senha definida com sucesso.')
      onSuccess?.()
    } catch (error) {
      form.setError('root', {
        message: error instanceof Error ? error.message : 'Não foi possível definir a senha.',
      })
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {/* Ajuda gerenciadores de senha a associar a credencial à conta. */}
        <input
          type="email"
          name="username"
          autoComplete="username"
          value={user?.email ?? ''}
          readOnly
          hidden
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nova senha</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="new-password" {...field} />
              </FormControl>
              <FormDescription>
                Mínimo de 10 caracteres, com letras maiúsculas, minúsculas e números.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirmation"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Confirme a senha</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormRootError message={form.formState.errors.root?.message} />
        <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? (
            <Loader2 className="animate-spin" aria-hidden />
          ) : (
            <KeyRound aria-hidden />
          )}
          Definir senha
        </Button>
      </form>
    </Form>
  )
}
