import { useAuth } from '@/features/auth/use-auth'
import { NAV_ITEMS, type NavItem } from '@/layouts/navigation'
import { hasMinimumRole } from '@/utils/schedule'

/** Itens de navegação visíveis para o papel do usuário atual. */
export function useVisibleNavItems(): NavItem[] {
  const { role } = useAuth()
  return NAV_ITEMS.filter(
    (item) =>
      hasMinimumRole(role, item.minRole) &&
      (!item.maxRole || hasMinimumRole(item.maxRole, role ?? 'admin')),
  )
}
