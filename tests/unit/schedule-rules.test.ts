import { describe, expect, it } from 'vitest'

import {
  absenceOn,
  buildJourneys,
  evaluateAbsenceConflicts,
  evaluateSchedule,
  summarizeWeek,
  type RuleEntry,
  type RuleSettings,
} from '@/utils/schedule-rules'
import { weekDates } from '@/utils/week'

const SETTINGS: RuleSettings = {
  maxDailyMinutes: 600,
  minRestMinutes: 660,
  breakRequiredAfterMinutes: 360,
  minBreakMinutes: 60,
}
const WEEK = weekDates('2026-12-07') // segunda a domingo
const EMPLOYEES = [{ id: 'e1', contractWeeklyMinutes: 2640 }]

let seq = 0
function work(
  date: string,
  start: string,
  end: string,
  breakMinutes = 60,
  employeeId = 'e1',
): RuleEntry {
  seq += 1
  return {
    id: `w${seq}`,
    employeeId,
    workDate: date,
    entryType: 'work',
    startTime: start,
    endTime: end,
    breakMinutes,
  }
}
function off(date: string, employeeId = 'e1'): RuleEntry {
  seq += 1
  return {
    id: `o${seq}`,
    employeeId,
    workDate: date,
    entryType: 'day_off',
    startTime: null,
    endTime: null,
    breakMinutes: 0,
  }
}
const codes = (entries: RuleEntry[], employees = EMPLOYEES, dates = WEEK) =>
  evaluateSchedule(entries, employees, dates, SETTINGS).map(
    (warning) => `${warning.code}@${warning.date ?? 'semana'}`,
  )

describe('buildJourneys', () => {
  it('une lançamentos do mesmo dia em uma jornada fracionada', () => {
    const [journey] = buildJourneys(
      [work('2026-12-07', '11:00', '15:00', 0), work('2026-12-07', '18:00', '22:00', 0)],
      '2026-12-07',
    )
    expect(journey).toMatchObject({
      parts: 2,
      netMinutes: 480,
      breakTaken: 180,
      longestGap: 180,
      start: 660,
      end: 1320,
    })
  })

  it('posiciona jornadas noturnas na linha do tempo', () => {
    const [journey] = buildJourneys([work('2026-12-08', '22:00', '04:00', 30)], '2026-12-07')
    expect(journey).toMatchObject({ start: 1440 + 1320, end: 1440 + 1320 + 360, netMinutes: 330 })
  })

  it('ignora lançamentos que não são trabalho', () => {
    expect(buildJourneys([off('2026-12-07')], '2026-12-07')).toEqual([])
  })
})

describe('evaluateSchedule — descanso entre jornadas (art. 66)', () => {
  it('alerta quando o descanso é menor que 11h, inclusive após turno noturno', () => {
    // termina 02:00 de terça; volta 10:00 de terça → 8h
    expect(
      codes([work('2026-12-07', '18:00', '02:00'), work('2026-12-08', '10:00', '16:00', 30)]),
    ).toEqual(['rest_between_shifts@2026-12-08'])
  })

  it('aceita exatamente 11h de descanso', () => {
    expect(
      codes([work('2026-12-07', '15:00', '23:00'), work('2026-12-08', '10:00', '18:00')]),
    ).toEqual([])
  })

  it('considera a jornada do dia anterior ao período (semana anterior)', () => {
    const previousSunday = work('2026-12-06', '20:00', '04:00')
    expect(codes([previousSunday, work('2026-12-07', '12:00', '20:00')])).toEqual([
      'rest_between_shifts@2026-12-07',
    ])
  })

  it('não emite avisos para jornadas apenas fora do período', () => {
    expect(
      codes([work('2026-12-05', '18:00', '23:00', 0), work('2026-12-06', '06:00', '20:00', 0)]),
    ).toEqual([])
  })

  it('não confunde partes da mesma jornada com jornadas distintas', () => {
    expect(
      codes([work('2026-12-07', '11:00', '14:00', 0), work('2026-12-07', '16:00', '20:00', 0)]),
    ).toEqual([])
  })
})

describe('evaluateSchedule — limites diários e intervalos (art. 59 e 71)', () => {
  it('alerta jornada acima do limite diário', () => {
    expect(codes([work('2026-12-07', '08:00', '20:00', 60)])).toEqual(['daily_limit@2026-12-07'])
  })

  it('exige 1h de intervalo acima de 6h', () => {
    const warnings = evaluateSchedule(
      [work('2026-12-07', '10:00', '18:00', 30)],
      EMPLOYEES,
      WEEK,
      SETTINGS,
    )
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatchObject({ code: 'missing_break', date: '2026-12-07' })
    expect(warnings[0]?.message).toBe(
      'Intervalo de 30min em 07/12/2026; o mínimo para esta jornada é 1h (art. 71).',
    )
  })

  it('exige 15min entre 4h e 6h e nada até 4h', () => {
    expect(codes([work('2026-12-07', '10:00', '15:00', 0)])).toEqual(['missing_break@2026-12-07'])
    expect(codes([work('2026-12-07', '10:00', '15:00', 15)])).toEqual([])
    expect(codes([work('2026-12-07', '10:00', '14:00', 0)])).toEqual([])
  })

  it('conta o tempo entre períodos fracionados como intervalo', () => {
    // 4h + 4h com 1h entre eles: intervalo cumprido sem break_minutes
    expect(
      codes([work('2026-12-07', '08:00', '12:00', 0), work('2026-12-07', '13:00', '17:00', 0)]),
    ).toEqual([])
  })

  it('informa intervalo intrajornada acima de 2h', () => {
    const warnings = evaluateSchedule(
      [work('2026-12-07', '11:00', '15:00', 0), work('2026-12-07', '18:00', '22:00', 0)],
      EMPLOYEES,
      WEEK,
      SETTINGS,
    )
    expect(warnings).toEqual([
      expect.objectContaining({ code: 'long_split_break', severity: 'info' }),
    ])
  })
})

describe('evaluateSchedule — semana', () => {
  it('alerta carga semanal acima do contrato', () => {
    const entries = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'].map(
      (date) => work(date, '09:00', '19:00', 60),
    )
    // 5 × 9h = 45h > 44h
    const warnings = evaluateSchedule(entries, EMPLOYEES, WEEK, SETTINGS)
    expect(warnings).toEqual([
      expect.objectContaining({
        code: 'weekly_contract',
        message: 'Carga de 45h na semana excede o contrato de 44h (+1h).',
      }),
    ])
  })

  it('respeita contratos parciais', () => {
    const entries = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'].map((date) =>
      work(date, '09:00', '17:00', 60),
    )
    // 4 × 7h = 28h > 25h
    expect(codes(entries, [{ id: 'e1', contractWeeklyMinutes: 1500 }])).toEqual([
      'weekly_contract@semana',
    ])
  })

  it('alerta ausência de descanso semanal', () => {
    const entries = WEEK.map((date) => work(date, '12:00', '16:00', 0))
    expect(codes(entries)).toEqual(['no_weekly_rest@semana'])
  })

  it('uma folga na semana atende ao descanso semanal', () => {
    const entries = WEEK.slice(0, 6).map((date) => work(date, '12:00', '16:00', 0))
    expect(codes([...entries, off(WEEK[6] as string)])).toEqual([])
  })

  it('avalia cada funcionário separadamente', () => {
    const entries = [
      work('2026-12-07', '18:00', '02:00', 60, 'e1'),
      work('2026-12-08', '10:00', '14:00', 0, 'e2'),
    ]
    expect(codes(entries, [...EMPLOYEES, { id: 'e2', contractWeeklyMinutes: 2640 }])).toEqual([])
  })

  it('retorna lista vazia sem período', () => {
    expect(
      evaluateSchedule([work('2026-12-07', '08:00', '20:00')], EMPLOYEES, [], SETTINGS),
    ).toEqual([])
  })
})

describe('summarizeWeek', () => {
  it('soma horas líquidas, noturnas e dias trabalhados dentro do período', () => {
    const summary = summarizeWeek(
      [
        work('2026-12-06', '18:00', '02:00', 60), // fora do período
        work('2026-12-07', '18:00', '02:00', 60),
        work('2026-12-08', '11:00', '15:00', 0),
        work('2026-12-08', '19:00', '23:00', 0),
        off('2026-12-09'),
      ],
      WEEK,
      { start: '22:00', end: '05:00' },
    )
    expect(summary.get('e1')).toEqual({
      netMinutes: 420 + 480,
      nightMinutes: 240 + 60,
      workDays: 2,
    })
  })
})

describe('evaluateAbsenceConflicts', () => {
  const vacation = {
    employeeId: 'e1',
    absenceType: 'vacation' as const,
    startDate: '2026-12-09',
    endDate: '2026-12-20',
  }

  it('alerta trabalho durante ausência aprovada, uma vez por dia', () => {
    const warnings = evaluateAbsenceConflicts(
      [
        work('2026-12-08', '10:00', '14:00', 0),
        work('2026-12-09', '10:00', '14:00', 0),
        work('2026-12-09', '18:00', '22:00', 0),
      ],
      [vacation],
      WEEK,
    )
    expect(warnings).toEqual([
      expect.objectContaining({
        code: 'absence_conflict',
        date: '2026-12-09',
        message:
          'Trabalho lançado em 09/12/2026 durante ausência aprovada (Férias, 09/12/2026 a 20/12/2026).',
      }),
    ])
  })

  it('ignora lançamentos que não são trabalho, outros funcionários e datas fora do período', () => {
    expect(
      evaluateAbsenceConflicts(
        [
          off('2026-12-10'),
          work('2026-12-10', '10:00', '14:00', 0, 'e2'),
          work('2026-12-21', '10:00', '14:00', 0),
        ],
        [vacation],
        WEEK,
      ),
    ).toEqual([])
  })

  it('absenceOn encontra a ausência que cobre a data', () => {
    expect(absenceOn([vacation], 'e1', '2026-12-20')).toBe(vacation)
    expect(absenceOn([vacation], 'e1', '2026-12-21')).toBeUndefined()
  })
})
