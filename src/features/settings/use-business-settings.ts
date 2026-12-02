import { useQuery } from '@tanstack/react-query'

import { useAppMutation } from '@/lib/mutations'
import { queryKeys } from '@/lib/query-keys'
import type { BusinessSettingsFormOutput } from '@/schemas/business-settings.schema'
import { fetchBusinessSettings, updateBusinessSettings } from '@/services/business-settings.service'

export function useBusinessSettings() {
  return useQuery({
    queryKey: queryKeys.businessSettings,
    queryFn: fetchBusinessSettings,
    staleTime: 10 * 60_000,
  })
}

export function useUpdateBusinessSettings() {
  return useAppMutation({
    mutationFn: (values: BusinessSettingsFormOutput) => updateBusinessSettings(values),
    successMessage: 'Configurações salvas.',
    invalidate: [queryKeys.businessSettings],
    errorToast: false,
  })
}
