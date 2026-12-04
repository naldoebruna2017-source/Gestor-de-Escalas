import { describe, expect, it } from 'vitest'

import type { ParsedEntry } from '@/features/schedule-import/cells'
import type { RawImportRow } from '@/features/schedule-import/layouts'
import {
  collectPeople,
  IGNORE,
  initialMapping,
  type MatchEmployee,
  personKey,
  suggestEmployee,
} from '@/features/schedule-import/matching'
import { buildPreview, type PreviewInput } from '@/features/schedule-import/preview'
import type { RuleEntry, RuleSettings } from '@/utils/schedule-rules'

const employee = (overrides: Partial<MatchEmployee> & { id: string; fullName: string }) =>
  ({
    displayName: null,
    registrationCode: null,
    status: 'active',
    terminationDate: null,
    contractWeeklyMinutes: 2640,
    ...overrides,
  }) as MatchEmployee

const ANA = employee({
  id: 'e-ana',
  fullName: 'Ana Souza',
  displayName: 'Aninha',
  registrationCode: 'M-01',
})
const BRUNO = employee({ id: 'e-bruno', fullName: 'Bruno Lima' })
const BRUNA = employee({ id: 'e-bruna', fullName: 'Bruna Alves' })
const CAIO = employee({
  id: 'e-caio',
  fullName: 'Caio Prado',
  status: 'terminated',
  terminationDate: '2027-02-02',
})
const EMPLOYEES = [ANA, BRUNO, BRUNA, CAIO]

const SETTINGS: RuleSettings = {
  maxDailyMinutes: 600,
  minRestMinutes: 660,
  breakRequiredAfterMinutes: 360,
  minBreakMinutes: 60,
}

const work = (
  startTime: string,
  endTime: string,
  breakMinutes: number | null = 60,
): ParsedEntry => ({
  kind: 'work',
  startTime,
  endTime,
  breakMinutes,
  shiftTemplateId: null,
  isSpecial: false,
})

let order = 0
function raw(
  name: string,
  date: string,
  entries: ParsedEntry[],
  extra: Partial<RawImportRow> = {},
) {
  order += 1
  return {
    ref: `Linha ${order + 1}`,
    order,
    employeeName: name,
    employeeCode: null,
    date,
    entries,
    notes: null,
    error: null,
    ...extra,
  } satisfies RawImportRow
}

function preview(rows: RawImportRow[], overrides: Partial<PreviewInput> = {}) {
  const people = collectPeople(rows, EMPLOYEES)
  return buildPreview({
    rows,
    mapping: initialMapping(people),
    employees: EMPLOYEES,
    existing: [],
    mode: 'replace',
    settings: SETTINGS,
    ...overrides,
  })
}

describe('associação de funcionários', () => {
  it('associa por matrícula, nome completo, nome curto e primeiro nome único', () => {
    expect(suggestEmployee('Qualquer', 'm-01', EMPLOYEES)?.id).toBe('e-ana')
    expect(suggestEmployee('ANA SOUZA', null, EMPLOYEES)?.id).toBe('e-ana')
    expect(suggestEmployee('aninha', null, EMPLOYEES)?.id).toBe('e-ana')
    expect(suggestEmployee('Caio', null, EMPLOYEES)?.id).toBe('e-caio')
  })

  it('não adivinha quando há ambiguidade ou nada parecido', () => {
    const twins = [...EMPLOYEES, employee({ id: 'e-ana2', fullName: 'Ana Paula' })]
    expect(suggestEmployee('Ana', null, twins)).toBeNull()
    expect(suggestEmployee('Bru', null, EMPLOYEES)).toBeNull()
    expect(suggestEmployee('Ana Lima', null, EMPLOYEES)).toBeNull()
    expect(suggestEmployee('', null, EMPLOYEES)).toBeNull()
  })

  it('agrupa as pessoas da planilha', () => {
    const rows = [
      raw('Ana Souza', '2027-02-01', [{ kind: 'day_off' }]),
      raw('ana souza', '2027-02-02', [{ kind: 'day_off' }]),
      raw('Desconhecido', '2027-02-02', [{ kind: 'day_off' }]),
    ]
    const people = collectPeople(rows, EMPLOYEES)
    expect(people).toHaveLength(2)
    expect(people[0]).toMatchObject({ rowCount: 2, suggestedId: 'e-ana' })
    expect(initialMapping(people)).toEqual({ [personKey('Ana Souza', null)]: 'e-ana' })
  })
})

describe('pré-visualização', () => {
  it('monta os lançamentos a gravar', () => {
    const result = preview([
      raw('Ana Souza', '2027-02-01', [work('18:00', '02:00')], { notes: 'Abertura' }),
      raw('Ana Souza', '2027-02-02', [{ kind: 'day_off' }]),
      raw('Bruno Lima', '2027-02-02', [work('10:00', '14:00', null), work('18:00', '22:00', null)]),
    ])
    // Jornada dividida com pausa de 4h: aviso da CLT (art. 71), sem bloquear.
    expect(result.summary).toEqual({ ok: 2, warning: 1, error: 0, skipped: 0 })
    expect(result.rows[2]?.status).toBe('warning')
    expect(result.range).toEqual({ from: '2027-02-01', to: '2027-02-02' })
    expect(result.blocking).toBeNull()
    expect(result.payload).toEqual([
      {
        row: expect.any(String),
        employee_id: 'e-ana',
        work_date: '2027-02-01',
        entry_type: 'work',
        shift_template_id: null,
        start_time: '18:00',
        end_time: '02:00',
        break_minutes: 60,
        is_special: false,
        notes: 'Abertura',
      },
      expect.objectContaining({ entry_type: 'day_off', start_time: null, break_minutes: 0 }),
      expect.objectContaining({ employee_id: 'e-bruno', start_time: '10:00', break_minutes: 0 }),
      expect.objectContaining({ employee_id: 'e-bruno', start_time: '18:00' }),
    ])
  })

  it('marca erros de leitura, funcionário não associado e desligado', () => {
    const result = preview([
      raw('Ana Souza', '2027-02-01', [], { error: 'conteúdo não reconhecido "xyz"' }),
      raw('Fulano', '2027-02-01', [{ kind: 'day_off' }]),
      raw('Caio Prado', '2027-02-02', [{ kind: 'day_off' }]),
      raw('Caio Prado', '2027-02-03', [{ kind: 'day_off' }]),
    ])
    expect(result.rows.map((row) => row.status)).toEqual(['error', 'error', 'ok', 'error'])
    expect(result.rows[0]?.messages).toEqual(['Conteúdo não reconhecido "xyz".'])
    expect(result.rows[1]?.messages[0]).toMatch(/não identificado/)
    expect(result.rows[3]?.messages[0]).toBe('Funcionário desligado em 02/02/2027.')
    expect(result.payload).toHaveLength(1)
  })

  it('respeita a associação manual e o "ignorar"', () => {
    const rows = [
      raw('Fulano', '2027-02-01', [{ kind: 'day_off' }]),
      raw('Ana Souza', '2027-02-01', [{ kind: 'day_off' }]),
    ]
    const result = buildPreview({
      rows,
      mapping: { [personKey('Fulano', null)]: 'e-bruno', [personKey('Ana Souza', null)]: IGNORE },
      employees: EMPLOYEES,
      existing: [],
      mode: 'replace',
      settings: null,
    })
    expect(result.rows.map((row) => row.status)).toEqual(['ok', 'skipped'])
    expect(result.rows[0]?.employeeName).toBe('Bruno Lima')
    expect(result.payload.map((item) => item.employee_id)).toEqual(['e-bruno'])
  })

  it('detecta conflitos dentro da planilha', () => {
    const result = preview([
      raw('Ana Souza', '2027-02-01', [work('18:00', '02:00')]),
      raw('Ana Souza', '2027-02-02', [work('01:00', '05:00', 0)]),
      raw('Ana Souza', '2027-02-03', [{ kind: 'day_off' }]),
      raw('Ana Souza', '2027-02-03', [{ kind: 'day_off' }]),
      raw('Ana Souza', '2027-02-04', [{ kind: 'day_off' }]),
      raw('Ana Souza', '2027-02-04', [work('10:00', '14:00', 0)]),
      raw('Bruno Lima', '2027-02-01', [work('10:00', '14:00', 0), work('13:00', '18:00', 0)]),
      raw('Bruno Lima', '2027-02-05', [work('10:00', '14:00', 0)]),
      raw('Bruno Lima', '2027-02-05', [work('18:00', '22:00', 0)]),
    ])
    const messages = result.rows.map((row) => `${row.status}: ${row.messages.join(' ')}`)
    expect(messages[1]).toMatch(/^error: Turno sobrepõe o turno da Linha/)
    expect(messages[3]).toMatch(/^error: Dia repetido na planilha/)
    expect(messages[5]).toMatch(/^error: Trabalho e folga\/ausência no mesmo dia/)
    expect(messages[6]).toBe('error: Turno sobrepõe outro turno da mesma célula.')
    // Dois turnos em linhas diferentes no mesmo dia (jornada dividida) são aceitos.
    expect(result.rows[7]?.status).not.toBe('error')
    expect(result.rows[8]?.status).not.toBe('error')
  })

  it('modo substituir: aponta lançamentos substituídos e conflitos com os mantidos', () => {
    const existing: RuleEntry[] = [
      {
        id: 'x1',
        employeeId: 'e-ana',
        workDate: '2027-02-01',
        entryType: 'work',
        startTime: '10:00',
        endTime: '14:00',
        breakMinutes: 0,
      },
      {
        id: 'x2',
        employeeId: 'e-bruno',
        workDate: '2027-01-31',
        entryType: 'work',
        startTime: '22:00',
        endTime: '06:00',
        breakMinutes: 60,
      },
    ]
    const result = preview(
      [
        raw('Ana Souza', '2027-02-01', [{ kind: 'day_off' }]),
        raw('Bruno Lima', '2027-02-01', [work('05:00', '09:00', 0)]),
      ],
      { existing },
    )
    expect(result.rows[0]).toMatchObject({ status: 'ok', replaces: 1 })
    expect(result.rows[1]).toMatchObject({ status: 'error' })
    expect(result.rows[1]?.messages[0]).toBe(
      'Turno sobrepõe um lançamento existente em 31/01/2027.',
    )
  })

  it('modo preencher: mantém os dias já lançados', () => {
    const existing: RuleEntry[] = [
      {
        id: 'x1',
        employeeId: 'e-ana',
        workDate: '2027-02-01',
        entryType: 'day_off',
        startTime: null,
        endTime: null,
        breakMinutes: 0,
      },
    ]
    const result = preview(
      [
        raw('Ana Souza', '2027-02-01', [work('10:00', '14:00', 0)]),
        raw('Ana Souza', '2027-02-02', [work('10:00', '14:00', 0)]),
      ],
      { existing, mode: 'fill' },
    )
    expect(result.rows.map((row) => row.status)).toEqual(['skipped', 'ok'])
    expect(result.payload).toHaveLength(1)
  })

  it('aplica os avisos diários da CLT sem bloquear a importação', () => {
    const result = preview([
      raw('Ana Souza', '2027-02-01', [work('18:00', '02:00', 0)]),
      raw('Ana Souza', '2027-02-02', [work('08:00', '12:00', 15)]),
    ])
    expect(result.rows[0]?.status).toBe('warning')
    expect(result.rows[0]?.messages.join(' ')).toMatch(/intervalo/i)
    expect(result.rows[1]?.status).toBe('warning')
    expect(result.rows[1]?.messages.join(' ')).toMatch(/descanso/i)
    expect(result.payload).toHaveLength(2)
  })
})
