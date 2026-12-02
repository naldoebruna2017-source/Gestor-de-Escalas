import { describe, expect, it } from 'vitest'

import { buildScheduleRows, indexWarnings } from '@/features/schedules/schedule-view-model'
import type { EmployeeWithRelations } from '@/services/employees.service'
import type { ScheduleEntry } from '@/services/schedules.service'

function employee(
  id: string,
  name: string,
  extra: Partial<EmployeeWithRelations> = {},
): EmployeeWithRelations {
  return {
    id,
    full_name: name,
    status: 'active',
    termination_date: null,
    deleted_at: null,
    department: null,
    ...extra,
  } as EmployeeWithRelations
}

function entry(id: string, employeeId: string, date: string, start: string | null): ScheduleEntry {
  return { id, employee_id: employeeId, work_date: date, start_time: start } as ScheduleEntry
}

describe('buildScheduleRows', () => {
  const dept = (name: string) => ({ id: name, name, deleted_at: null })

  it('ordena por setor (sem setor por último) e nome', () => {
    const rows = buildScheduleRows(
      [
        employee('1', 'Zeca', { department: dept('Bar') }),
        employee('2', 'Ana'),
        employee('3', 'Bruno', { department: dept('Bar') }),
        employee('4', 'Carla', { department: dept('Atendimento') }),
      ],
      [],
      '2026-12-07',
    )
    expect(rows.map((row) => row.employee.full_name)).toEqual(['Carla', 'Bruno', 'Zeca', 'Ana'])
  })

  it('oculta desligados antes da semana e arquivados sem lançamentos', () => {
    const rows = buildScheduleRows(
      [
        employee('1', 'Desligado antes', { status: 'terminated', termination_date: '2026-12-01' }),
        employee('2', 'Desligado na semana', {
          status: 'terminated',
          termination_date: '2026-12-09',
        }),
        employee('3', 'Arquivado', { deleted_at: '2026-11-01T00:00:00Z' }),
        employee('4', 'Arquivado com lançamento', { deleted_at: '2026-11-01T00:00:00Z' }),
      ],
      [entry('e1', '4', '2026-12-07', '10:00')],
      '2026-12-07',
    )
    expect(rows.map((row) => row.employee.full_name)).toEqual([
      'Arquivado com lançamento',
      'Desligado na semana',
    ])
  })

  it('agrupa lançamentos por data em ordem de horário', () => {
    const [row] = buildScheduleRows(
      [employee('1', 'Ana')],
      [
        entry('b', '1', '2026-12-07', '18:00'),
        entry('a', '1', '2026-12-07', '11:00'),
        entry('c', '1', '2026-12-08', null),
      ],
      '2026-12-07',
    )
    expect(row?.cells['2026-12-07']?.map((item) => item.id)).toEqual(['a', 'b'])
    expect(row?.cells['2026-12-08']?.map((item) => item.id)).toEqual(['c'])
  })
})

describe('indexWarnings', () => {
  it('indexa avisos por célula e por funcionário', () => {
    const { byCell, byEmployee } = indexWarnings([
      {
        code: 'daily_limit',
        severity: 'warning',
        employeeId: '1',
        date: '2026-12-07',
        message: 'a',
      },
      { code: 'weekly_contract', severity: 'warning', employeeId: '1', message: 'b' },
    ])
    expect(byCell.get('1|2026-12-07')).toHaveLength(1)
    expect(byEmployee.get('1')).toHaveLength(2)
  })
})
