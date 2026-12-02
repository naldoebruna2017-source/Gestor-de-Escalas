import { Moon } from 'lucide-react'

import { entryLabel } from '@/features/schedules/entry-format'
import { ENTRY_CHIP_CLASSES } from '@/features/schedules/entry-styles'
import { cn } from '@/lib/utils'
import type { ScheduleEntry } from '@/services/schedules.service'
import { ENTRY_TYPE_META } from '@/utils/schedule'

type EntryChipProps = {
  entry: ScheduleEntry
  templateCode?: string | null
  onClick?: () => void
  disabled?: boolean
  employeeName: string
}

export function EntryChip({
  entry,
  templateCode,
  onClick,
  disabled,
  employeeName,
}: EntryChipProps) {
  const tone = entry.entry_type === 'work' && entry.is_special ? 'special' : entry.entry_type
  const label = entryLabel(entry)
  const description = [
    ENTRY_TYPE_META[entry.entry_type].label,
    entry.entry_type === 'work' ? label : null,
    entry.is_special ? 'horário especial' : null,
    entry.is_overnight ? 'termina no dia seguinte' : null,
    templateCode ? `modelo ${templateCode}` : null,
    entry.notes ? `obs.: ${entry.notes}` : null,
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={
        [templateCode ? `Modelo ${templateCode}` : null, entry.notes].filter(Boolean).join(' · ') ||
        undefined
      }
      aria-label={`Editar lançamento de ${employeeName}: ${description}`}
      className={cn(
        'relative flex w-full min-w-0 cursor-pointer items-center gap-0.5 rounded-md border px-1 py-1 text-left text-xs font-medium tabular-nums transition-[filter] hover:brightness-125 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:hover:brightness-100',
        ENTRY_CHIP_CLASSES[tone],
      )}
    >
      <span className="truncate">{label}</span>
      {entry.is_overnight && <Moon className="size-3 shrink-0" aria-hidden />}
      {entry.notes && (
        <span
          aria-hidden
          className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-current ring-2 ring-card"
        />
      )}
    </button>
  )
}
