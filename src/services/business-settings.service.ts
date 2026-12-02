import { getSupabase } from '@/lib/supabase'
import { ensureAffected } from '@/services/service-utils'
import type { BusinessSettingsFormOutput } from '@/schemas/business-settings.schema'
import type { BusinessSettings } from '@/types/domain'

export async function fetchBusinessSettings(): Promise<BusinessSettings | null> {
  const { data, error } = await getSupabase()
    .from('business_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function updateBusinessSettings(input: BusinessSettingsFormOutput): Promise<void> {
  const { data, error } = await getSupabase()
    .from('business_settings')
    .update({
      business_name: input.businessName,
      week_starts_on: input.weekStartsOn,
      night_period_start: input.nightPeriodStart,
      night_period_end: input.nightPeriodEnd,
      standard_daily_work_minutes: input.standardDaily,
      max_daily_work_minutes: input.maxDaily,
      standard_weekly_work_minutes: input.standardWeekly,
      min_rest_between_shifts_minutes: input.minRestBetweenShifts,
      break_required_after_minutes: input.breakRequiredAfter,
      min_break_minutes: input.minBreak,
    })
    .eq('id', 1)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}
