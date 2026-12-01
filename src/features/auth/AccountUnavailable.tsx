import { useState } from 'react'
import { LogOut, UserX } from 'lucide-react'

import { BrandMark } from '@/components/common/BrandMark'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/features/auth/use-auth'

export function AccountUnavailable({ reason }: { reason: 'inactive' | 'error' }) {
  const { signOut } = useAuth()
  const [pending, setPending] = useState(false)

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <BrandMark />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserX className="size-5 text-day-off" aria-hidden />
              {reason === 'inactive' ? 'Conta indisponível' : 'Falha ao carregar perfil'}
            </CardTitle>
            <CardDescription>
              {reason === 'inactive'
                ? 'Sua conta está desativada ou ainda não foi liberada. Procure o administrador do sistema.'
                : 'Não foi possível carregar seu perfil. Verifique sua conexão e tente novamente.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              disabled={pending}
              onClick={async () => {
                setPending(true)
                try {
                  await signOut()
                } finally {
                  setPending(false)
                }
              }}
            >
              <LogOut aria-hidden />
              Sair
            </Button>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
