import { getSupabase } from '@/lib/supabase'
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
