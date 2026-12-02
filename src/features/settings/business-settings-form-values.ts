import type { BusinessSettingsFormInput } from '@/schemas/business-settings.schema'
import type { BusinessSettings } from '@/types/domain'
import { formatTime } from '@/utils/datetime'
import { formatDurationInput } from '@/utils/masks'

export function toFormValues(settings: BusinessSettings): BusinessSettingsFormInput {
  return {
    businessName: settings.business_name,
    weekStartsOn: settings.week_starts_on,
    nightPeriodStart: formatTime(settings.night_period_start),
    nightPeriodEnd: formatTime(settings.night_period_end),
    standardDaily: formatDurationInput(settings.standard_daily_work_minutes),
    maxDaily: formatDurationInput(settings.max_daily_work_minutes),
    standardWeekly: formatDurationInput(settings.standard_weekly_work_minutes),
    minRestBetweenShifts: formatDurationInput(settings.min_rest_between_shifts_minutes),
    breakRequiredAfter: formatDurationInput(settings.break_required_after_minutes),
    minBreak: formatDurationInput(settings.min_break_minutes),
  }
}
