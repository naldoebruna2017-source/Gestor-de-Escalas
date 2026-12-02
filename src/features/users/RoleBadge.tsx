import { Badge } from '@/components/ui/badge'
import type { AppRole } from '@/types/domain'
import { ROLE_LABELS } from '@/utils/schedule'

const VARIANTS: Record<AppRole, 'special' | 'success' | 'outline'> = {
  admin: 'special',
  manager: 'success',
  employee: 'outline',
}

export function RoleBadge({ role }: { role: AppRole }) {
  return <Badge variant={VARIANTS[role]}>{ROLE_LABELS[role]}</Badge>
}
