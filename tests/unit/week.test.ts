import { describe, expect, it } from 'vitest'

import {
  addDaysIso,
  datesBetween,
  diffDaysIso,
  formatDayMonth,
  formatWeekRange,
  monthBounds,
  weekDates,
  weekStartFor,
} from '@/utils/week'

describe('utilitários de semana', () => {
  it('soma dias atravessando meses e anos', () => {
    expect(addDaysIso('2026-12-28', 7)).toBe('2027-01-04')
    expect(addDaysIso('2028-03-01', -1)).toBe('2028-02-29')
    expect(diffDaysIso('2026-12-07', '2026-12-14')).toBe(7)
  })

  it('encontra o início da semana conforme a configuração', () => {
    // 2026-12-09 é quarta-feira
    expect(weekStartFor('2026-12-09', 1)).toBe('2026-12-07') // segunda
    expect(weekStartFor('2026-12-09', 0)).toBe('2026-12-06') // domingo
    expect(weekStartFor('2026-12-07', 1)).toBe('2026-12-07')
    expect(weekStartFor('2026-12-06', 1)).toBe('2026-11-30') // domingo pertence à semana anterior
    expect(weekStartFor('2026-12-09', 3)).toBe('2026-12-09')
  })

  it('lista as datas do período', () => {
    expect(weekDates('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ])
    expect(datesBetween('2026-12-07', '2026-12-09')).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ])
  })

  it('formata intervalos e cabeçalhos', () => {
    expect(formatWeekRange('2026-12-07', '2026-12-13')).toBe('07/12/2026 – 13/12/2026')
    expect(formatDayMonth('2026-12-07')).toBe('07/12')
  })
})

describe('monthBounds', () => {
  it('calcula o mês atual e o anterior, inclusive fevereiro bissexto e virada de ano', () => {
    expect(monthBounds('2026-12-15')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(monthBounds('2026-01-31', -1)).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    expect(monthBounds('2028-03-10', -1)).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
})
