import { useQuery } from '@tanstack/react-query'

import { queryKeys } from '@/lib/query-keys'
import {
  getMyEmployee,
  listMyAbsences,
  listMyPublishedEntries,
} from '@/services/my-schedule.service'

export function useMyEmployee(userId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.mySchedule.employee(userId),
    queryFn: () => getMyEmployee(userId as string),
    enabled: Boolean(userId),
  })
}

export function useMyPublishedEntries(employeeId: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: [...queryKeys.mySchedule.week(from, to), employeeId],
    queryFn: () => listMyPublishedEntries(employeeId as string, from, to),
    enabled: Boolean(employeeId),
  })
}

export function useMyAbsences(employeeId: string | undefined, from: string) {
  return useQuery({
    queryKey: [...queryKeys.mySchedule.absences, employeeId, from],
    queryFn: () => listMyAbsences(employeeId as string, from),
    enabled: Boolean(employeeId),
  })
}
