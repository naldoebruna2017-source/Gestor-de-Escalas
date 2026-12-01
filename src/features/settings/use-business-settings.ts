import { useQuery } from '@tanstack/react-query'

import { fetchBusinessSettings } from '@/services/business-settings.service'

export const businessSettingsQueryKey = ['business-settings'] as const

export function useBusinessSettings() {
  return useQuery({
    queryKey: businessSettingsQueryKey,
    queryFn: fetchBusinessSettings,
    staleTime: 10 * 60_000,
  })
}
