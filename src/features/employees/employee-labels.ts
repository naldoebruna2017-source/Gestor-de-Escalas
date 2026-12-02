import type { EmploymentStatus } from '@/types/domain'

export const EMPLOYMENT_STATUS_META: Record<
  EmploymentStatus,
  { label: string; variant: 'success' | 'warning' | 'dayOff' }
> = {
  active: { label: 'Ativo', variant: 'success' },
  on_leave: { label: 'Afastado', variant: 'warning' },
  terminated: { label: 'Desligado', variant: 'dayOff' },
}
