import { describe, expect, it } from 'vitest'

import { computeShiftMetrics } from '@/features/shifts/shift-metrics'
import { AppError } from '@/lib/errors'
import { employeeSchema } from '@/schemas/employee.schema'
import { toEmployeeRow } from '@/services/employees.service'
import { ensureAffected } from '@/services/service-utils'

describe('computeShiftMetrics', () => {
  it('calcula jornada noturna com período configurado', () => {
    expect(
      computeShiftMetrics('18:00', '02:00', 60, { start: '22:00:00', end: '05:00:00' }),
    ).toEqual({
      grossMinutes: 480,
      netMinutes: 420,
      nightMinutes: 240,
      overnight: true,
    })
  })

  it('retorna null para entradas inválidas', () => {
    expect(computeShiftMetrics('18:0', '02:00', 0)).toBeNull()
    expect(computeShiftMetrics('10:00', '10:00', 0)).toBeNull()
    expect(computeShiftMetrics('10:00', '11:00', 60)).toBeNull()
    expect(computeShiftMetrics('10:00', '11:00', Number.NaN)).toBeNull()
  })
})

describe('ensureAffected', () => {
  it('falha quando a RLS filtra o UPDATE silenciosamente', () => {
    expect(() => ensureAffected([])).toThrow(AppError)
    expect(() => ensureAffected(null)).toThrow(/permissão/)
    expect(() => ensureAffected([{ id: '1' }])).not.toThrow()
  })
})

describe('toEmployeeRow', () => {
  it('descarta data de desligamento quando o funcionário não está desligado', () => {
    const values = employeeSchema.parse({
      fullName: 'Ana Lima',
      displayName: '',
      registrationCode: '',
      establishment: '',
      email: '',
      phone: '',
      departmentId: 'none',
      positionId: 'none',
      status: 'on_leave',
      hireDate: '',
      terminationDate: '10/10/2026',
      contractWeekly: '44:00',
      color: '',
      profileId: 'none',
      notes: '',
    })
    expect(toEmployeeRow(values)).toMatchObject({
      full_name: 'Ana Lima',
      status: 'on_leave',
      termination_date: null,
      contract_weekly_minutes: 2640,
    })
  })
})
