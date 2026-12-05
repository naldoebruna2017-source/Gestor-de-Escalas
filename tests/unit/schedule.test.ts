import { describe, expect, it } from 'vitest'

import { ENTRY_TYPE_META, hasMinimumRole } from '@/utils/schedule'

describe('hasMinimumRole', () => {
  it('respeita a hierarquia admin > manager > employee', () => {
    expect(hasMinimumRole('admin', 'manager')).toBe(true)
    expect(hasMinimumRole('manager', 'manager')).toBe(true)
    expect(hasMinimumRole('employee', 'manager')).toBe(false)
    expect(hasMinimumRole('manager', 'admin')).toBe(false)
  })

  it('nega acesso sem papel (perfil inativo ou não carregado)', () => {
    expect(hasMinimumRole(null, 'employee')).toBe(false)
    expect(hasMinimumRole(undefined, 'employee')).toBe(false)
  })
})

describe('ENTRY_TYPE_META', () => {
  it('cobre todos os tipos de lançamento com rótulos em português', () => {
    expect(Object.keys(ENTRY_TYPE_META).sort()).toEqual(
      [
        'absence',
        'bonus_day_off',
        'day_off',
        'medical_leave',
        'time_bank',
        'vacation',
        'work',
      ].sort(),
    )
    expect(ENTRY_TYPE_META.day_off).toMatchObject({ label: 'Folga', tone: 'dayOff' })
    expect(ENTRY_TYPE_META.work).toMatchObject({ label: 'Trabalho', tone: 'success' })
  })
})
