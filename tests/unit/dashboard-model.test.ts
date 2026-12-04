import { describe, expect, it } from 'vitest'

import { buildDashboardModel } from '@/features/dashboard/dashboard-model'
import type { AbsenceWithEmployee } from '@/services/absences.service'
import { weekDates } from '@/utils/week'

import { employeeFixture, entryFixture, periodFixture } from '../components/schedule-fixtures'

const TODAY = '2026-12-08'
const WEEK = weekDates('2026-12-07')

function absence(extra: Partial<AbsenceWithEmployee>): AbsenceWithEmployee {
  return {
    id: 'a',
    employee_id: 'e3',
    absence_type: 'vacation',
    start_date: '2026-12-08',
    end_date: '2026-12-15',
    status: 'approved',
    reason: null,
    document_path: null,
    requested_by: null,
    reviewed_by: null,
    reviewed_at: null,
    created_at: '',
    updated_at: '',
    employee: {
      id: 'e3',
      full_name: 'Carla',
      display_name: null,
      color: null,
      deleted_at: null,
      department_id: null,
    },
    ...extra,
  }
}

const employees = [
  employeeFixture('e1', 'Ana'),
  employeeFixture('e2', 'Bruno', { contract_weekly_minutes: 1800 }),
  employeeFixture('e3', 'Carla'),
  employeeFixture('e4', 'Davi', { status: 'on_leave' }),
  employeeFixture('e5', 'Arquivado', { deleted_at: '2026-11-01T00:00:00Z' }),
]

describe('buildDashboardModel', () => {
  it('calcula indicadores do dia e da semana a partir do período vigente', () => {
    const model = buildDashboardModel({
      today: TODAY,
      weekDates: WEEK,
      employees,
      period: periodFixture({
        status: 'published',
        published_version: 1,
        published_at: 'x',
        has_unpublished_changes: false,
      }),
      entries: [
        entryFixture({ id: '1', employee_id: 'e1', work_date: '2026-12-08' }), // 18–02, 7h
        entryFixture({
          id: '2',
          employee_id: 'e2',
          work_date: '2026-12-08',
          start_time: '10:00:00',
          end_time: '16:00:00',
          break_minutes: 15,
          is_overnight: false,
        }),
        entryFixture({
          id: '3',
          employee_id: 'e2',
          work_date: '2026-12-09',
          entry_type: 'day_off',
          start_time: null,
          end_time: null,
          break_minutes: 0,
          is_overnight: null,
        }),
        entryFixture({ id: '4', employee_id: 'e1', work_date: '2026-12-07', period_id: 'outro' }), // de outro período: ignorado
      ],
      absences: [
        absence({}),
        absence({
          id: 'p',
          employee_id: 'e2',
          status: 'pending',
          start_date: '2026-12-20',
          end_date: '2026-12-20',
        }),
      ],
    })

    expect(model).toMatchObject({
      activeEmployees: 3,
      onLeaveEmployees: 1,
      scheduledToday: 2,
      overnightToday: 1,
      absentToday: 1,
      weeklyNetMinutes: 420 + 345,
      weeklyContractMinutes: 2640 + 1800 + 2640,
      pendingAbsences: 1,
    })
    expect(model.dailyHours[1]).toEqual({ day: 'Ter', dayLong: 'Terça-feira', hours: 12.8 })
    expect(model.todayShifts.map((shift) => shift.start)).toEqual(['10:00:00', '18:00:00'])
    expect(model.upcomingAbsences.map((item) => item.id)).toEqual(['a', 'p'])
    expect(model.alerts.map((alert) => alert.id)).toEqual(['pending_absences'])
  })

  it('aponta semana sem escala, rascunho e alterações pendentes', () => {
    const base = { today: TODAY, weekDates: WEEK, employees, entries: [], absences: [] }
    expect(buildDashboardModel({ ...base, period: null }).alerts.map((a) => a.id)).toEqual([
      'no_period',
    ])
    expect(
      buildDashboardModel({ ...base, period: periodFixture() }).alerts.map((a) => a.id),
    ).toEqual(['draft'])
    expect(
      buildDashboardModel({
        ...base,
        period: periodFixture({
          status: 'published',
          published_version: 2,
          published_at: 'x',
          has_unpublished_changes: true,
        }),
      }).alerts.map((a) => a.id),
    ).toEqual(['unpublished'])
  })
})
