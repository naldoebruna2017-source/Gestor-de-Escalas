import type { ScheduleEntry } from '@/services/schedules.service'
import { formatTime } from '@/utils/datetime'
import { ENTRY_TYPE_META } from '@/utils/schedule'

export function entryLabel(entry: ScheduleEntry): string {
  if (entry.entry_type === 'work' && entry.start_time && entry.end_time) {
    return `${formatTime(entry.start_time)}–${formatTime(entry.end_time)}`
  }
  return ENTRY_TYPE_META[entry.entry_type].label
}
