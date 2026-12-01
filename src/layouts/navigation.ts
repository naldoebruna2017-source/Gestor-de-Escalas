import {
  BarChart3,
  CalendarDays,
  CalendarOff,
  Clock,
  LayoutDashboard,
  Settings,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'

import type { AppRole } from '@/types/domain'

export type NavItem = {
  label: string
  path: string
  icon: LucideIcon
  /** Papel mínimo para visualizar o item. */
  minRole: AppRole
  /** Papel máximo (itens exclusivos de funcionário). */
  maxRole?: AppRole
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard, minRole: 'manager' },
  { label: 'Escalas', path: '/escalas', icon: CalendarDays, minRole: 'manager' },
  { label: 'Funcionários', path: '/funcionarios', icon: Users, minRole: 'manager' },
  { label: 'Turnos', path: '/turnos', icon: Clock, minRole: 'manager' },
  { label: 'Folgas e ausências', path: '/ausencias', icon: CalendarOff, minRole: 'manager' },
  { label: 'Relatórios', path: '/relatorios', icon: BarChart3, minRole: 'manager' },
  { label: 'Configurações', path: '/configuracoes', icon: Settings, minRole: 'manager' },
  {
    label: 'Minha escala',
    path: '/minha-escala',
    icon: UserRound,
    minRole: 'employee',
    maxRole: 'employee',
  },
]
