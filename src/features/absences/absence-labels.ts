import type { AbsenceStatus, AbsenceType } from '@/types/domain'
import { ENTRY_TYPE_META } from '@/utils/schedule'

export const ABSENCE_STATUS_META: Record<
  AbsenceStatus,
  { label: string; variant: 'warning' | 'success' | 'dayOff' | 'outline' }
> = {
  pending: { label: 'Pendente', variant: 'warning' },
  approved: { label: 'Aprovada', variant: 'success' },
  rejected: { label: 'Recusada', variant: 'dayOff' },
  cancelled: { label: 'Cancelada', variant: 'outline' },
}

export function absenceTypeLabel(type: AbsenceType): string {
  return ENTRY_TYPE_META[type].label
}
