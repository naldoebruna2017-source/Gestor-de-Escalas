import { useQuery } from '@tanstack/react-query'

import { listReportEntries, type ReportSource } from '@/services/reports.service'

export function useReportEntries(source: ReportSource, from: string | null, to: string | null) {
  return useQuery({
    queryKey: ['reports', 'entries', source, from, to],
    queryFn: () => listReportEntries(source, from as string, to as string),
    enabled: Boolean(from && to),
  })
}
