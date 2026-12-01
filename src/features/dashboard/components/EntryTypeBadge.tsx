import { Badge } from '@/components/ui/badge'
import type { ScheduleEntryType } from '@/types/domain'
import { ENTRY_TYPE_META } from '@/utils/schedule'

export function EntryTypeBadge({
  type,
  special = false,
}: {
  type: ScheduleEntryType
  special?: boolean
}) {
  if (type === 'work' && special) {
    return <Badge variant="special">Horário especial</Badge>
  }
  const meta = ENTRY_TYPE_META[type]
  return <Badge variant={meta.tone}>{meta.label}</Badge>
}

export function EntryTypeLegend() {
  const types = Object.keys(ENTRY_TYPE_META) as ScheduleEntryType[]
  return (
    <div className="flex flex-wrap gap-2" aria-label="Legenda de tipos de lançamento">
      {types.map((type) => (
        <EntryTypeBadge key={type} type={type} />
      ))}
      <EntryTypeBadge type="work" special />
    </div>
  )
}
