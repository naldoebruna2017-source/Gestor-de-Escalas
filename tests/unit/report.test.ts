import { describe, expect, it } from 'vitest'

import { csvCell, formatCsvNumber, toCsv } from '@/utils/csv'
import {
  buildReport,
  employedDays,
  fullWeeksIn,
  type ReportEmployee,
  type ReportInput,
} from '@/utils/report'
import type { RuleEntry } from '@/utils/schedule-rules'
import { datesBetween } from '@/utils/week'

const SETTINGS: ReportInput['settings'] = {
  maxDailyMinutes: 600,
  minRestMinutes: 660,
  breakRequiredAfterMinutes: 360,
  minBreakMinutes: 60,
  standardDailyMinutes: 480,
  nightStart: '22:00',
  nightEnd: '05:00',
}

function employee(id: string, name: string, extra: Partial<ReportEmployee> = {}): ReportEmployee {
  return {
    id,
    name,
    department: null,
    contractWeeklyMinutes: 2640,
    hireDate: null,
    terminationDate: null,
    archived: false,
    ...extra,
  }
}

let seq = 0
function work(
  employeeId: string,
  date: string,
  start: string,
  end: string,
  breakMinutes = 60,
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
function nonWork(employeeId: string, date: string, entryType: RuleEntry['entryType']): RuleEntry {
  seq += 1
  return {
    id: `n${seq}`,
    employeeId,
    workDate: date,
    entryType,
    startTime: null,
    endTime: null,
    breakMinutes: 0,
  }
}

// 07/12/2026 (segunda) a 20/12/2026 (domingo): duas semanas completas
const DATES = datesBetween('2026-12-07', '2026-12-20')

describe('fullWeeksIn e employedDays', () => {
  it('considera apenas semanas completas no período', () => {
    expect(fullWeeksIn(DATES, 1).map((week) => week[0])).toEqual(['2026-12-07', '2026-12-14'])
    expect(fullWeeksIn(datesBetween('2026-12-09', '2026-12-20'), 1).map((week) => week[0])).toEqual(
      ['2026-12-14'],
    )
    expect(fullWeeksIn(DATES, 0)).toHaveLength(1) // semanas de domingo a sábado
  })

  it('conta somente os dias contratados', () => {
    expect(employedDays(employee('e', 'x', { hireDate: '2026-12-14' }), DATES)).toBe(7)
    expect(employedDays(employee('e', 'x', { terminationDate: '2026-12-08' }), DATES)).toBe(2)
  })
})

describe('buildReport', () => {
  it('calcula horas, contrato proporcional, saldo, noturnas, domingos e horas extras', () => {
    const entries = [
      work('e1', '2026-12-07', '18:00', '02:00'), // 7h, 4h noturnas
      work('e1', '2026-12-08', '09:00', '19:00'), // 9h → hora extra (> 8h)
      work('e1', '2026-12-13', '11:00', '15:00', 0), // domingo, 4h
    ]
    const report = buildReport({
      dates: DATES,
      weekStartsOn: 1,
      employees: [
        employee('e1', 'Ana'),
        employee('e2', 'Bruno', { hireDate: '2026-12-14', contractWeeklyMinutes: 1800 }),
      ],
      entries,
      absences: [],
      settings: SETTINGS,
    })
    const ana = report.rows.find((row) => row.employeeId === 'e1')
    expect(ana).toMatchObject({
      workDays: 3,
      netMinutes: 420 + 540 + 240,
      contractMinutes: 5280, // 2 semanas × 44h
      balanceMinutes: 1200 - 5280,
      nightMinutes: 240,
      sundaysWorked: 1,
      overtimeDays: 1,
    })
    expect(report.rows.find((row) => row.employeeId === 'e2')?.contractMinutes).toBe(1800) // admitido na 2ª semana
    expect(report.totals.netMinutes).toBe(1200)
    expect(report.fullWeeks).toBe(2)
  })

  it('soma ausências por dia, com a ausência aprovada prevalecendo sobre a escala', () => {
    const report = buildReport({
      dates: DATES,
      weekStartsOn: 1,
      employees: [employee('e1', 'Ana')],
      entries: [
        nonWork('e1', '2026-12-07', 'day_off'),
        nonWork('e1', '2026-12-08', 'bonus_day_off'),
        nonWork('e1', '2026-12-10', 'day_off'),
        nonWork('e1', '2026-12-11', 'absence'),
      ],
      absences: [
        {
          employeeId: 'e1',
          absenceType: 'vacation',
          startDate: '2026-12-10',
          endDate: '2026-12-12',
        },
      ],
      settings: SETTINGS,
    })
    expect(report.rows[0]?.absenceDays).toEqual({
      day_off: 1,
      bonus_day_off: 1,
      vacation: 3,
      medical_leave: 0,
      absence: 0,
      time_bank: 0,
    })
  })

  it('avalia regras semanais por semana, sem acusar falta de folga num período longo', () => {
    // Trabalha 7 dias espalhados em duas semanas: nenhuma semana sem folga.
    const scattered = [
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
    ].map((date) => work('e1', date, '12:00', '16:00', 0))
    const ok = buildReport({
      dates: DATES,
      weekStartsOn: 1,
      employees: [employee('e1', 'Ana')],
      entries: scattered,
      absences: [],
      settings: SETTINGS,
    })
    expect(ok.warnings.filter((warning) => warning.code === 'no_weekly_rest')).toEqual([])

    // Trabalha todos os dias da 2ª semana: um aviso semanal.
    const everyDay = datesBetween('2026-12-14', '2026-12-20').map((date) =>
      work('e1', date, '12:00', '16:00', 0),
    )
    const flagged = buildReport({
      dates: DATES,
      weekStartsOn: 1,
      employees: [employee('e1', 'Ana')],
      entries: everyDay,
      absences: [],
      settings: SETTINGS,
    })
    expect(flagged.warnings.filter((warning) => warning.code === 'no_weekly_rest')).toHaveLength(1)
    expect(flagged.rows[0]?.warnings).toBe(1)
  })

  it('inclui arquivados apenas se tiverem lançamentos e ignora lançamentos fora do período', () => {
    const report = buildReport({
      dates: DATES,
      weekStartsOn: 1,
      employees: [
        employee('e1', 'Ativo sem escala'),
        employee('e2', 'Arquivado', { archived: true }),
        employee('e3', 'Arquivado com escala', { archived: true }),
        employee('e4', 'Desligado antes', { terminationDate: '2026-11-30' }),
      ],
      entries: [
        work('e3', '2026-12-07', '10:00', '14:00', 0),
        work('e1', '2026-12-06', '10:00', '14:00', 0),
      ],
      absences: [],
      settings: SETTINGS,
    })
    expect(report.rows.map((row) => row.name)).toEqual(['Arquivado com escala', 'Ativo sem escala'])
    expect(report.rows.find((row) => row.employeeId === 'e1')?.netMinutes).toBe(0)
  })
})

describe('CSV', () => {
  it('usa ponto e vírgula, vírgula decimal e BOM', () => {
    expect(
      toCsv(
        ['Nome', 'Horas'],
        [
          ['Ana; Lima', 7.5],
          ['Bruno "B"', 8],
        ],
      ),
    ).toBe('﻿Nome;Horas\r\n"Ana; Lima";7,50\r\n"Bruno ""B""";8\r\n')
    expect(formatCsvNumber(-1.25)).toBe('-1,25')
  })

  it('neutraliza fórmulas em textos (CSV injection)', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`)
    expect(csvCell('+5511999')).toBe("'+5511999")
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(csvCell(-3)).toBe('-3') // números negativos não são alterados
    expect(csvCell(null)).toBe('')
  })
})
