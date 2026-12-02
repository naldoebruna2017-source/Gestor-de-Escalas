import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { FullScreenLoader } from '@/components/common/FullScreenLoader'
import { AccountUnavailable } from '@/features/auth/AccountUnavailable'
import { ForcedPasswordChange } from '@/features/auth/ForcedPasswordChange'
import { useAuth } from '@/features/auth/use-auth'

/** Exige sessão válida, perfil ativo e senha pessoal definida para acessar as rotas filhas. */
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

  // Conta criada/redefinida com senha temporária: exige senha pessoal antes de prosseguir.
  if (profile.must_change_password) {
    return <ForcedPasswordChange />
  }

  return <Outlet />
}
