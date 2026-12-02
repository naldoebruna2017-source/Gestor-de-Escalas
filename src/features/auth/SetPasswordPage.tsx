import { useEffect, useRef, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { FullScreenLoader } from '@/components/common/FullScreenLoader'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { AuthCardLayout } from '@/features/auth/AuthCardLayout'
import { SetPasswordForm } from '@/features/auth/SetPasswordForm'
import { useAuth } from '@/features/auth/use-auth'
import { verifyEmailLink, type EmailOtpLinkType } from '@/services/auth.service'

const LINK_TYPES: readonly EmailOtpLinkType[] = ['invite', 'recovery']

/**
 * Destino dos links de convite e recuperação enviados por email
 * (`/definir-senha?token_hash=…&type=invite|recovery`). Valida o link,
 * abre a sessão e permite definir a senha.
 */
export default function SetPasswordPage() {
  const { status } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tokenHash = params.get('token_hash')
  const type = params.get('type') as EmailOtpLinkType | null
  const hasLink = Boolean(tokenHash && type && LINK_TYPES.includes(type))

  const [verifying, setVerifying] = useState(hasLink)
  const [linkError, setLinkError] = useState<string | null>(null)
  const verified = useRef(false)

  useEffect(() => {
    // O token é de uso único: evita a segunda execução do StrictMode.
    if (!hasLink || verified.current) return
    verified.current = true
    verifyEmailLink(tokenHash as string, type as EmailOtpLinkType)
      .catch((error: unknown) =>
        setLinkError(error instanceof Error ? error.message : 'Link inválido ou expirado.'),
      )
      .finally(() => {
        setVerifying(false)
        // Remove o token da barra de endereços e do histórico.
        setParams({}, { replace: true })
      })
  }, [hasLink, tokenHash, type, setParams])

  if (verifying || status === 'loading') {
    return <FullScreenLoader label="Validando link…" />
  }

  if (linkError || status !== 'authenticated') {
    return (
      <AuthCardLayout title="Link inválido" description="Não foi possível validar o acesso.">
        <div className="space-y-4">
          <Alert variant="destructive">
            <AlertCircle aria-hidden />
            <AlertDescription>
              {linkError ?? 'O link expirou ou já foi utilizado. Solicite um novo.'}
            </AlertDescription>
          </Alert>
          <Button asChild variant="outline" className="w-full">
            <Link to="/login">Voltar ao login</Link>
          </Button>
        </div>
      </AuthCardLayout>
    )
  }

  return (
    <AuthCardLayout
      title={type === 'invite' ? 'Bem-vindo(a)!' : 'Definir nova senha'}
      description="Crie a senha que você usará para entrar no sistema."
    >
      <SetPasswordForm onSuccess={() => navigate('/', { replace: true })} />
    </AuthCardLayout>
  )
}
