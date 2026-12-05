import type { ScheduleEntryType } from '@/types/domain'

/** Classes por tipo de lançamento (cores do domínio: verde trabalho, vermelho folga, azul especial). */
export const ENTRY_CHIP_CLASSES: Record<ScheduleEntryType | 'special', string> = {
  work: 'border-success/30 bg-success-muted text-success',
  special: 'border-special/40 bg-special-muted text-special',
  day_off: 'border-day-off/30 bg-day-off-muted text-day-off',
  /** Day Off: mesma cor da folga, borda tracejada para diferenciar. */
  bonus_day_off: 'border-dashed border-day-off/60 bg-day-off-muted text-day-off',
  vacation: 'border-vacation/30 bg-vacation-muted text-vacation',
  medical_leave: 'border-warning/30 bg-warning-muted text-warning',
  absence: 'border-destructive/40 bg-destructive/15 text-destructive',
  time_bank: 'border-time-bank/30 bg-time-bank-muted text-time-bank',
}
