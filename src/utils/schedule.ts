import type { AppRole, ScheduleEntryType } from '@/types/domain'

export type EntryTypeTone =
  'success' | 'dayOff' | 'vacation' | 'warning' | 'destructive' | 'timeBank'

export const ENTRY_TYPE_META: Record<
  ScheduleEntryType,
  { label: string; shortLabel: string; tone: EntryTypeTone }
> = {
  work: { label: 'Trabalho', shortLabel: 'T', tone: 'success' },
  day_off: { label: 'Folga', shortLabel: 'F', tone: 'dayOff' },
  bonus_day_off: { label: 'Day Off', shortLabel: 'DO', tone: 'dayOff' },
  vacation: { label: 'Férias', shortLabel: 'FE', tone: 'vacation' },
  medical_leave: { label: 'Atestado', shortLabel: 'AT', tone: 'warning' },
  absence: { label: 'Falta', shortLabel: 'FA', tone: 'destructive' },
  time_bank: { label: 'Banco de horas', shortLabel: 'BH', tone: 'timeBank' },
}

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: 'Administrador',
  manager: 'Gerente',
  employee: 'Funcionário',
}

const ROLE_LEVEL: Record<AppRole, number> = { employee: 0, manager: 1, admin: 2 }

/** Verifica se o papel atual atende ao papel mínimo exigido. */
export function hasMinimumRole(current: AppRole | null | undefined, required: AppRole): boolean {
  if (!current) return false
  return ROLE_LEVEL[current] >= ROLE_LEVEL[required]
}
