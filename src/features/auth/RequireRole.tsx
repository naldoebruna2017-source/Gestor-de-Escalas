import type { ReactNode } from 'react'
import { ShieldAlert } from 'lucide-react'

import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/features/auth/use-auth'
import type { AppRole } from '@/types/domain'
import { hasMinimumRole } from '@/utils/schedule'

/**
 * Restringe a renderização por papel. É uma conveniência de interface:
 * a autorização efetiva é garantida pelas políticas RLS no banco.
 */
export function RequireRole({ minRole, children }: { minRole: AppRole; children: ReactNode }) {
  const { role } = useAuth()

  if (!hasMinimumRole(role, minRole)) {
    return (
      <Card className="mx-auto max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="size-5 text-day-off" aria-hidden />
            Acesso restrito
          </CardTitle>
          <CardDescription>Seu perfil não tem permissão para acessar esta área.</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return <>{children}</>
}
