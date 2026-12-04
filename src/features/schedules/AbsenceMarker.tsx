import { CalendarOff } from 'lucide-react'

import { ENTRY_CHIP_CLASSES } from '@/features/schedules/entry-styles'
import { cn } from '@/lib/utils'
import type { AbsenceType } from '@/types/domain'
import { ENTRY_TYPE_META } from '@/utils/schedule'

/** Ausência aprovada no dia (somente leitura; gerida em Folgas e ausências). */
export function AbsenceMarker({ type }: { type: AbsenceType }) {
  const label = ENTRY_TYPE_META[type].label
  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-1 rounded-md border border-dashed px-1 py-0.5 text-[11px] font-medium opacity-80',
        ENTRY_CHIP_CLASSES[type],
      )}
      title={`Ausência aprovada: ${label} (gerida em Folgas e ausências)`}
      role="img"
      aria-label={`Ausência aprovada: ${label}`}
    >
      <CalendarOff className="size-3 shrink-0" aria-hidden />
      <span className="truncate" aria-hidden>
        {label}
      </span>
    </div>
  )
}
