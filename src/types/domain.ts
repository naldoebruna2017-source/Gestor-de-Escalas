import type { Enums, Tables } from '@/types/database.types'

export type AppRole = Enums<'app_role'>
export type ScheduleEntryType = Enums<'schedule_entry_type'>
export type AbsenceType = Enums<'absence_type'>
export type AbsenceStatus = Enums<'absence_status'>
export type SchedulePeriodStatus = Enums<'schedule_period_status'>
export type EmploymentStatus = Enums<'employment_status'>

export type Profile = Tables<'profiles'>
export type Employee = Tables<'employees'>
export type ShiftTemplate = Tables<'shift_templates'>
export type SchedulePeriod = Tables<'schedule_periods'>
export type ScheduleEntry = Tables<'schedule_entries'>
export type PublishedScheduleEntry = Tables<'published_schedule_entries'>
export type Absence = Tables<'absences'>
export type BusinessSettings = Tables<'business_settings'>
