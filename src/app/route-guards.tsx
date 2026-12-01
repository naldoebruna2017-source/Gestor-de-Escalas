import { Navigate, Outlet } from 'react-router-dom'

import { RequireRole } from '@/features/auth/RequireRole'
import { useAuth } from '@/features/auth/use-auth'
import { hasMinimumRole } from '@/utils/schedule'

/** Agrupa rotas exclusivas da gestão (admin/gerente). */
export function StaffRoutes() {
  return (
    <RequireRole minRole="manager">
      <Outlet />
    </RequireRole>
  )
}

/** Página inicial conforme o papel: gestão → dashboard; funcionário → minha escala. */
export function HomeRedirect({ staffElement }: { staffElement: React.ReactNode }) {
  const { role } = useAuth()
  if (!hasMinimumRole(role, 'manager')) {
    return <Navigate to="/minha-escala" replace />
  }
  return <>{staffElement}</>
}
