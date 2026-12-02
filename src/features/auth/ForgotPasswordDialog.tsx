import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'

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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { forgotPasswordSchema, type ForgotPasswordForm } from '@/schemas/user.schema'
import { requestPasswordReset } from '@/services/auth.service'

export function ForgotPasswordDialog({
  open,
  onOpenChange,
  initialEmail,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialEmail: string
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Redefinir senha</DialogTitle>
          <DialogDescription>
            Enviaremos um link para o seu email. Se não receber, peça ao administrador uma senha
            temporária.
          </DialogDescription>
        </DialogHeader>
        {/* Monta a cada abertura: estado e formulário sempre começam limpos. */}
        {open && (
          <ForgotPasswordContent initialEmail={initialEmail} onClose={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ForgotPasswordContent({
  initialEmail,
  onClose,
}: {
  initialEmail: string
  onClose: () => void
}) {
  const [sent, setSent] = useState(false)
  const form = useForm<ForgotPasswordForm>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: initialEmail },
  })

  async function onSubmit(values: ForgotPasswordForm) {
    try {
      await requestPasswordReset(values.email)
      setSent(true)
    } catch (error) {
      form.setError('root', {
        message: error instanceof Error ? error.message : 'Não foi possível enviar o email.',
      })
    }
  }

  if (sent) {
    return (
      <div className="space-y-4">
        <Alert>
          <CheckCircle2 className="text-success" aria-hidden />
          <AlertDescription>
            Se houver uma conta com este email, você receberá o link em instantes.
          </AlertDescription>
        </Alert>
        <DialogFooter>
          <Button onClick={onClose}>Fechar</Button>
        </DialogFooter>
      </div>
    )
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="email" inputMode="email" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormRootError message={form.formState.errors.root?.message} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
            Enviar link
          </Button>
        </DialogFooter>
      </form>
    </Form>
  )
}
