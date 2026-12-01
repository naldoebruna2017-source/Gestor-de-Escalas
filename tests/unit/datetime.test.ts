import { describe, expect, it } from 'vitest'

import {
  brDateToIso,
  capitalize,
  formatDate,
  formatDateTime,
  formatDuration,
  formatShiftRange,
  formatTime,
  formatWeekday,
  isOvernight,
  isValidTime,
  netWorkMinutes,
  nightMinutes,
  parseIsoDate,
  shiftDurationMinutes,
  todayInAppZone,
} from '@/utils/datetime'

describe('datas', () => {
  it('formata datas de calendário como DD/MM/AAAA sem deslocamento de fuso', () => {
    expect(formatDate('2026-12-01')).toBe('01/12/2026')
    expect(formatDate('2026-01-31')).toBe('31/01/2026')
  })

  it('converte instantes para America/Sao_Paulo', () => {
    // 02:30 UTC = 23:30 do dia anterior em São Paulo (UTC-3)
    expect(formatDate('2026-12-02T02:30:00Z')).toBe('01/12/2026')
    expect(formatDateTime('2026-12-02T02:30:00Z')).toBe('01/12/2026 23:30')
  })

  it('calcula "hoje" no fuso do sistema', () => {
    expect(todayInAppZone(new Date('2026-12-02T01:00:00Z'))).toBe('2026-12-01')
    expect(todayInAppZone(new Date('2026-12-02T03:00:00Z'))).toBe('2026-12-02')
  })

  it('converte DD/MM/AAAA para ISO validando datas inexistentes', () => {
    expect(brDateToIso('25/12/2026')).toBe('2026-12-25')
    expect(brDateToIso('29/02/2028')).toBe('2028-02-29')
    expect(brDateToIso('29/02/2026')).toBeNull()
    expect(brDateToIso('31/04/2026')).toBeNull()
    expect(brDateToIso('2026-12-25')).toBeNull()
  })

  it('rejeita ISO inválido', () => {
    expect(parseIsoDate('2026-13-01')).toBeNull()
    expect(parseIsoDate('abc')).toBeNull()
  })

  it('nomeia o dia da semana em português', () => {
    expect(formatWeekday('2026-12-07')).toBe('segunda-feira')
    expect(formatWeekday('2026-12-06', 'short')).toBe('dom')
    expect(capitalize(formatWeekday('2026-12-08'))).toBe('Terça-feira')
  })

  it('lança erro para instante inválido', () => {
    expect(() => formatDateTime('não é data')).toThrow(RangeError)
  })
})

describe('horários e jornadas', () => {
  it('valida e formata horários em 24h', () => {
    expect(isValidTime('23:59')).toBe(true)
    expect(isValidTime('24:00')).toBe(false)
    expect(isValidTime('7:00')).toBe(false)
    expect(formatTime('22:00:00')).toBe('22:00')
  })

  it('calcula duração de jornada diurna', () => {
    expect(shiftDurationMinutes('08:00', '17:00')).toBe(540)
    expect(isOvernight('08:00', '17:00')).toBe(false)
  })

  it('calcula jornada que atravessa a meia-noite', () => {
    expect(shiftDurationMinutes('22:00', '02:00')).toBe(240)
    expect(shiftDurationMinutes('18:00', '02:00')).toBe(480)
    expect(isOvernight('22:00', '02:00')).toBe(true)
    expect(formatShiftRange('22:00:00', '02:00:00')).toBe('22:00 – 02:00 (+1)')
  })

  it('trata término igual ao início como 24h (consistente com o banco)', () => {
    expect(shiftDurationMinutes('10:00', '10:00')).toBe(1440)
  })

  it('desconta o intervalo e valida limites', () => {
    expect(netWorkMinutes('18:00', '02:00', 60)).toBe(420)
    expect(() => netWorkMinutes('10:00', '11:00', 60)).toThrow(RangeError)
    expect(() => netWorkMinutes('10:00', '11:00', -1)).toThrow(RangeError)
  })

  it('calcula minutos no período noturno (22h–5h)', () => {
    expect(nightMinutes('18:00', '02:00')).toBe(240)
    expect(nightMinutes('22:00', '05:00')).toBe(420)
    expect(nightMinutes('08:00', '17:00')).toBe(0)
    expect(nightMinutes('03:00', '08:00')).toBe(120)
    expect(nightMinutes('20:00', '06:00')).toBe(420)
  })

  it('formata durações', () => {
    expect(formatDuration(480)).toBe('8h')
    expect(formatDuration(450)).toBe('7h30')
    expect(formatDuration(45)).toBe('45min')
    expect(formatDuration(-90)).toBe('-1h30')
  })
})
