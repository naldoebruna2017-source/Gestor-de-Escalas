import type { EmployeeWithRelations } from '@/services/employees.service'
import type { ScheduleEntry, SchedulePeriod } from '@/services/schedules.service'
import type { ShiftTemplateWithDepartment } from '@/services/shift-templates.service'

const ts = '2026-12-01T12:00:00Z'

export const settingsFixture = {
  id: 1,
  business_name: 'Bar',
  timezone: 'America/Sao_Paulo',
  week_starts_on: 1,
  night_period_start: '22:00:00',
  night_period_end: '05:00:00',
  max_daily_work_minutes: 600,
  standard_daily_work_minutes: 480,
  standard_weekly_work_minutes: 2640,
  min_rest_between_shifts_minutes: 660,
  break_required_after_minutes: 360,
  min_break_minutes: 60,
  created_at: ts,
  updated_at: ts,
  updated_by: null,
}

export function employeeFixture(
  id: string,
  name: string,
  extra: Partial<EmployeeWithRelations> = {},
) {
  return {
    id,
    profile_id: null,
    full_name: name,
    display_name: null,
    registration_code: null,
    establishment: null,
    email: null,
    phone: null,
    department_id: null,
    position_id: null,
    status: 'active',
    hire_date: null,
    termination_date: null,
    contract_weekly_minutes: 2640,
    color: null,
    notes: null,
    created_at: ts,
    updated_at: ts,
    deleted_at: null,
    department: null,
    position: null,
    profile: null,
    ...extra,
  } as EmployeeWithRelations
}

export function periodFixture(extra: Partial<SchedulePeriod> = {}): SchedulePeriod {
  return {
    id: 'p1',
    start_date: '2026-12-07',
    end_date: '2026-12-13',
    status: 'draft',
    published_version: 0,
    published_at: null,
    published_by: null,
    has_unpublished_changes: true,
    notes: null,
    created_by: null,
    created_at: ts,
    updated_at: ts,
    deleted_at: null,
    ...extra,
  }
}

export function entryFixture(
  extra: Partial<ScheduleEntry> & Pick<ScheduleEntry, 'id' | 'employee_id' | 'work_date'>,
): ScheduleEntry {
  return {
    period_id: 'p1',
    entry_type: 'work',
    shift_template_id: null,
    start_time: '18:00:00',
    end_time: '02:00:00',
    break_minutes: 60,
    starts_at: null,
    ends_at: null,
    is_overnight: true,
    is_special: false,
    notes: null,
    created_by: null,
    updated_by: null,
    created_at: ts,
    updated_at: ts,
    ...extra,
  }
}

export const templateFixture: ShiftTemplateWithDepartment = {
  id: 't1',
  name: 'Noite',
  code: 'N',
  start_time: '18:00:00',
  end_time: '02:00:00',
  break_minutes: 60,
  gross_minutes: 480,
  is_overnight: true,
  is_special: false,
  color: null,
  department_id: null,
  is_active: true,
  created_at: ts,
  updated_at: ts,
  deleted_at: null,
  department: null,
}
