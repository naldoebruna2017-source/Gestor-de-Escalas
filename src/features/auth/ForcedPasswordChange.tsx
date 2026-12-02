import { LogOut } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { AuthCardLayout } from '@/features/auth/AuthCardLayout'
import { SetPasswordForm } from '@/features/auth/SetPasswordForm'
import { useAuth } from '@/features/auth/use-auth'

/** Exibida quando o usuário entrou com senha temporária. */
export function ForcedPasswordChange() {
  const { signOut } = useAuth()
  return (
    <AuthCardLayout
      title="Defina sua senha"
      description="Você entrou com uma senha temporária. Crie uma senha pessoal para continuar."
      footer={
        <div className="flex justify-center">
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            <LogOut aria-hidden />
            Sair
          </Button>
        </div>
      }
    >
      <SetPasswordForm />
    </AuthCardLayout>
  )
}
