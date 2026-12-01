import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, Loader2, LogIn } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'

import { BrandMark } from '@/components/common/BrandMark'
import { FullScreenLoader } from '@/components/common/FullScreenLoader'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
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
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden p-4">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,oklch(0.68_0.15_250/0.12),transparent_60%)]"
      />
      <div className="relative w-full max-w-sm space-y-6">
        <BrandMark className="justify-center" />
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Entrar</CardTitle>
            <CardDescription>
              Acesse com o email e a senha cadastrados pelo administrador.
            </CardDescription>
          </CardHeader>
          <CardContent>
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
                      <FormLabel>Senha</FormLabel>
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
                  {submitting ? (
                    <Loader2 className="animate-spin" aria-hidden />
                  ) : (
                    <LogIn aria-hidden />
                  )}
                  {submitting ? 'Entrando…' : 'Entrar'}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
        <p className="text-center text-xs text-muted-foreground">
          Não possui acesso? Solicite ao gerente responsável.
        </p>
      </div>
    </main>
  )
}
