import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { FullScreenLoader } from '@/components/common/FullScreenLoader'
import { AccountUnavailable } from '@/features/auth/AccountUnavailable'
import { useAuth } from '@/features/auth/use-auth'

/** Exige sessão válida e perfil ativo para acessar as rotas filhas. */
export function RequireAuth() {
  const { status, profile, profileLoading, profileError } = useAuth()
  const location = useLocation()

  if (status === 'loading' || (status === 'authenticated' && profileLoading)) {
    return <FullScreenLoader label="Verificando sessão…" />
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (profileError || !profile || !profile.is_active) {
    return <AccountUnavailable reason={profileError ? 'error' : 'inactive'} />
  }

  return <Outlet />
}
