import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, Loader2, LogIn } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'

import { FullScreenLoader } from '@/components/common/FullScreenLoader'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { AuthCardLayout } from '@/features/auth/AuthCardLayout'
import { ForgotPasswordDialog } from '@/features/auth/ForgotPasswordDialog'
import { useAuth } from '@/features/auth/use-auth'
import { loginSchema, type LoginFormValues } from '@/schemas/auth.schema'

function safeRedirect(value: unknown): string {
  // Aceita apenas caminhos internos para evitar open redirect.
  if (typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')) {
    return value
  }
  return '/'
}

export default function LoginPage() {
  const { status, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [forgotOpen, setForgotOpen] = useState(false)
  const redirectTo = safeRedirect((location.state as { from?: unknown } | null)?.from)

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  if (status === 'loading') return <FullScreenLoader />
  if (status === 'authenticated') return <Navigate to={redirectTo} replace />

  async function onSubmit(values: LoginFormValues) {
    setSubmitError(null)
    try {
      await signIn(values.email, values.password)
      navigate(redirectTo, { replace: true })
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Não foi possível entrar.')
    }
  }

  const submitting = form.formState.isSubmitting

  return (
    <AuthCardLayout
      title="Entrar"
      description="Acesse com o email e a senha cadastrados pelo administrador."
      footer={
        <p className="text-center text-xs text-muted-foreground">
          Não possui acesso? Solicite ao gerente responsável.
        </p>
      }
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="nome@exemplo.com"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <FormLabel>Senha</FormLabel>
                  <button
                    type="button"
                    onClick={() => setForgotOpen(true)}
                    className="cursor-pointer text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                </div>
                <FormControl>
                  <Input type="password" autoComplete="current-password" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {submitError && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden />
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          )}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? <Loader2 className="animate-spin" aria-hidden /> : <LogIn aria-hidden />}
            {submitting ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>
      </Form>
      <ForgotPasswordDialog
        open={forgotOpen}
        onOpenChange={setForgotOpen}
        initialEmail={form.getValues('email')}
      />
    </AuthCardLayout>
  )
}
