import { describe, expect, it } from 'vitest'

import {
  parseDateValue,
  parseDurationMinutes,
  parseEntryText,
  parseEntryType,
  parseTimeValue,
  type ShiftTemplateRef,
} from '@/features/schedule-import/cells'
import { parseSheetRows } from '@/features/schedule-import/layouts'
import {
  decodeText,
  parseCsv,
  readWorkbook,
  templateCsv,
} from '@/features/schedule-import/workbook'

import { GRID_XLSX, LIST_XLSX } from '../fixtures/xlsx-fixtures'

const NIGHT: ShiftTemplateRef = {
  id: 't-noite',
  name: 'Noite',
  code: 'N',
  startTime: '19:00:00',
  endTime: '03:00:00',
  breakMinutes: 60,
  isSpecial: false,
}

describe('células: datas', () => {
  it('lê Date, número de série e textos', () => {
    expect(parseDateValue(new Date(Date.UTC(2027, 1, 1)), 2026)).toEqual({
      iso: '2027-02-01',
      hadYear: true,
    })
    expect(parseDateValue(46419, 2026)?.iso).toBe('2027-02-01')
    expect(parseDateValue('01/02/2027', 2026)?.iso).toBe('2027-02-01')
    expect(parseDateValue('1/2/27', 2026)?.iso).toBe('2027-02-01')
    expect(parseDateValue('2027-02-01', 2026)?.iso).toBe('2027-02-01')
    expect(parseDateValue('Seg 01/02', 2027)).toEqual({ iso: '2027-02-01', hadYear: false })
  })

  it('rejeita datas inexistentes, horários e horas puras', () => {
    expect(parseDateValue('31/02/2027', 2027)).toBeNull()
    expect(parseDateValue('18:00', 2027)).toBeNull()
    expect(parseDateValue('10-14', 2027)).toBeNull()
    expect(parseDateValue(new Date(Date.UTC(1899, 11, 30, 18)), 2027)).toBeNull()
    expect(parseDateValue('Folga', 2027)).toBeNull()
    expect(parseDateValue(0.75, 2027)).toBeNull()
  })
})

describe('células: horários e durações', () => {
  it('lê horários em vários formatos', () => {
    expect(parseTimeValue(new Date(Date.UTC(1899, 11, 30, 18, 30)))).toBe('18:30')
    expect(parseTimeValue(0.75)).toBe('18:00')
    expect(parseTimeValue(0.0833333333)).toBe('02:00')
    expect(parseTimeValue('18:00')).toBe('18:00')
    expect(parseTimeValue('7h')).toBe('07:00')
    expect(parseTimeValue('18h30')).toBe('18:30')
    expect(parseTimeValue('24:00')).toBe('00:00')
    expect(parseTimeValue('25:00')).toBeNull()
    expect(parseTimeValue('abc')).toBeNull()
  })

  it('lê intervalos', () => {
    expect(parseDurationMinutes(60)).toBe(60)
    expect(parseDurationMinutes('60 min')).toBe(60)
    expect(parseDurationMinutes('1h')).toBe(60)
    expect(parseDurationMinutes('1,5h')).toBe(90)
    expect(parseDurationMinutes('1h30')).toBe(90)
    expect(parseDurationMinutes('1:00')).toBe(60)
    expect(parseDurationMinutes(1 / 24)).toBe(60)
    expect(parseDurationMinutes('muito')).toBeNull()
  })
})

describe('células: conteúdo da escala', () => {
  it('reconhece os tipos de lançamento', () => {
    expect(parseEntryType('Folga')).toBe('day_off')
    expect(parseEntryType('F')).toBe('day_off')
    expect(parseEntryType('Day Off')).toBe('bonus_day_off')
    expect(parseEntryType('DO')).toBe('bonus_day_off')
    expect(parseEntryType('FÉRIAS')).toBe('vacation')
    expect(parseEntryType('Atestado')).toBe('medical_leave')
    expect(parseEntryType('falta')).toBe('absence')
    expect(parseEntryType('BH')).toBe('time_bank')
    expect(parseEntryType('Banco de horas')).toBe('time_bank')
    expect(parseEntryType('Trabalho')).toBe('work')
    expect(parseEntryType('outra coisa')).toBeNull()
  })

  it('lê faixas de horário com intervalo e destaque', () => {
    expect(parseEntryText('18:00-02:00', [])).toEqual({
      ok: true,
      value: [
        {
          kind: 'work',
          startTime: '18:00',
          endTime: '02:00',
          breakMinutes: null,
          shiftTemplateId: null,
          isSpecial: false,
        },
      ],
    })
    const variants: Array<[string, string, string, number | null]> = [
      ['18h às 2h (1h)', '18:00', '02:00', 60],
      ['18-02 int 60', '18:00', '02:00', 60],
      ['18:00 a 02:00 intervalo 30min', '18:00', '02:00', 30],
      ['10:30–14:45', '10:30', '14:45', null],
      ['18 as 24', '18:00', '00:00', null],
    ]
    for (const [text, start, end, breakMinutes] of variants) {
      const result = parseEntryText(text, [])
      expect(result.ok, text).toBe(true)
      if (result.ok) {
        expect(result.value[0]).toMatchObject({ startTime: start, endTime: end, breakMinutes })
      }
    }
    const special = parseEntryText('18-02*', [])
    expect(special.ok && special.value[0]).toMatchObject({ isSpecial: true })
  })

  it('usa turnos pré-definidos pelo nome ou código', () => {
    for (const text of ['Noite', 'noite', 'N']) {
      const result = parseEntryText(text, [NIGHT])
      expect(result.ok && result.value[0]).toMatchObject({
        startTime: '19:00',
        endTime: '03:00',
        breakMinutes: 60,
        shiftTemplateId: 't-noite',
      })
    }
  })

  it('aceita jornada dividida e rejeita conteúdo inválido', () => {
    const split = parseEntryText('10-14 / 18-22', [])
    expect(
      split.ok && split.value.map((entry) => entry.kind === 'work' && entry.startTime),
    ).toEqual(['10:00', '18:00'])
    expect(parseEntryText('10-14\n18-22', []).ok).toBe(true)
    expect(parseEntryText('Folga', [])).toEqual({ ok: true, value: [{ kind: 'day_off' }] })
    expect(parseEntryText('', [])).toEqual({ ok: true, value: [] })
    expect(parseEntryText('xyz', [])).toMatchObject({ ok: false })
    expect(parseEntryText('18-18', [])).toMatchObject({
      ok: false,
      error: 'entrada e saída iguais',
    })
    expect(parseEntryText('25-02', [])).toMatchObject({ ok: false })
    expect(parseEntryText('18-02 talvez', [])).toMatchObject({ ok: false })
    expect(parseEntryText('Folga + 10-14', [])).toMatchObject({ ok: false })
  })
})

describe('CSV', () => {
  it('detecta o separador e trata aspas', () => {
    expect(parseCsv('﻿a;b;c\r\n1;"x;y";"diz ""oi"""\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', 'x;y', 'diz "oi"'],
    ])
    expect(parseCsv('a,b\n"linha\nquebrada",2')).toEqual([
      ['a', 'b'],
      ['linha\nquebrada', '2'],
    ])
    expect(parseCsv('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('decodifica UTF-8 ou Windows-1252', () => {
    expect(decodeText(new TextEncoder().encode('Férias').buffer as ArrayBuffer)).toBe('Férias')
    const latin1 = new Uint8Array([0x46, 0xe9, 0x72, 0x69, 0x61, 0x73])
    expect(decodeText(latin1.buffer)).toBe('Férias')
  })

  it('o modelo tem o cabeçalho do formato lista', () => {
    const rows = parseCsv(templateCsv())
    expect(rows[0]).toEqual([
      'Funcionário',
      'Matrícula',
      'Data',
      'Tipo',
      'Entrada',
      'Saída',
      'Intervalo (min)',
      'Especial',
      'Observação',
    ])
  })
})

describe('formato lista', () => {
  it('lê o modelo padrão em CSV', async () => {
    const csv = [
      'Funcionário;Data;Tipo;Entrada;Saída;Intervalo;Observação',
      'Ana Souza;01/02/2027;;18:00;02:00;1h;Abertura',
      'Ana Souza;02/02;Folga;;;;',
      'Bruno;03/02/2027;;;;;',
      'Bruno;03/02/2027;Trabalho;;;;',
      'Bruno;04/02/2027;Noite;;;;',
      ';05/02/2027;Folga;;;;',
      'Bruno;sem data;Folga;;;;',
      'Bruno;06/02/2027;;10:00;;;',
    ].join('\n')
    const [sheet] = await readWorkbook(
      new TextEncoder().encode(csv).buffer as ArrayBuffer,
      'escala.csv',
    )
    const result = parseSheetRows(sheet!.rows, { templates: [NIGHT], referenceYear: 2027 })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.layout).toBe('list')
    const [work, dayOff, missing, workNoTimes, template, noName, badDate, noEnd] = result.rows
    expect(work).toMatchObject({
      ref: 'Linha 2',
      employeeName: 'Ana Souza',
      date: '2027-02-01',
      notes: 'Abertura',
      error: null,
      entries: [{ kind: 'work', startTime: '18:00', endTime: '02:00', breakMinutes: 60 }],
    })
    expect(dayOff).toMatchObject({ date: '2027-02-02', entries: [{ kind: 'day_off' }] })
    expect(missing?.error).toBe('informe o tipo ou o horário')
    expect(workNoTimes?.error).toBe('trabalho sem entrada e saída')
    expect(template?.entries[0]).toMatchObject({ shiftTemplateId: 't-noite' })
    expect(noName?.error).toBe('funcionário não informado')
    expect(badDate?.error).toBe('data inválida "sem data"')
    expect(noEnd?.error).toBe('saída inválida ou ausente')
  })

  it('lê o modelo padrão em .xlsx (células de data e hora)', async () => {
    const sheets = await readWorkbook(LIST_XLSX(), 'escala-lista.xlsx')
    expect(sheets.map((sheet) => sheet.name)).toEqual(['Modelo'])
    const result = parseSheetRows(sheets[0]!.rows, { templates: [], referenceYear: 2027 })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.rows).toHaveLength(3)
    expect(result.rows[0]).toMatchObject({
      date: '2027-02-01',
      notes: 'Abertura',
      entries: [
        { kind: 'work', startTime: '18:00', endTime: '02:00', breakMinutes: 60, isSpecial: true },
      ],
    })
    expect(result.rows[1]).toMatchObject({
      employeeCode: 'M-02',
      date: '2027-02-02',
      entries: [{ kind: 'day_off' }],
    })
    expect(result.rows[2]?.error).toBe('saída inválida ou ausente')
  })
})

describe('formato grade', () => {
  it('lê blocos semanais com datas reais e textos "Seg 08/02"', async () => {
    const sheets = await readWorkbook(GRID_XLSX(), 'escala-grade.xlsx')
    // A aba vazia é descartada.
    expect(sheets.map((sheet) => sheet.name)).toEqual(['Escala Fev'])
    const result = parseSheetRows(sheets[0]!.rows, { templates: [NIGHT], referenceYear: 2027 })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.layout).toBe('grid')

    const byRef = Object.fromEntries(result.rows.map((row) => [row.ref, row]))
    expect(byRef['Linha 3, col. B']).toMatchObject({
      employeeName: 'Ana Souza',
      date: '2027-02-01',
      entries: [{ kind: 'work', startTime: '18:00', endTime: '02:00', breakMinutes: 60 }],
    })
    expect(byRef['Linha 3, col. C']?.entries).toEqual([{ kind: 'day_off' }])
    expect(byRef['Linha 3, col. D']?.entries[0]).toMatchObject({ shiftTemplateId: 't-noite' })
    expect(byRef['Linha 4, col. B']?.entries).toHaveLength(2)
    expect(byRef['Linha 4, col. C']?.entries).toEqual([{ kind: 'time_bank' }])
    expect(byRef['Linha 4, col. D']).toBeUndefined() // célula vazia
    expect(byRef['Linha 7, col. B']).toMatchObject({
      date: '2027-02-08',
      entries: [{ kind: 'vacation' }],
    })
    expect(byRef['Linha 8, col. B']?.error).toBe('conteúdo não reconhecido "xyz"')
    expect(byRef['Linha 8, col. C']?.entries[0]).toMatchObject({
      startTime: '18:00',
      endTime: '02:00',
      breakMinutes: 60,
    })
    expect(result.rows).toHaveLength(9)
  })

  it('ajusta a virada de ano em datas sem ano', () => {
    const rows = [
      ['Nome', '30/12', '31/12', '01/01'],
      ['Ana', 'Folga', 'Folga', 'Folga'],
    ]
    const result = parseSheetRows(rows, { templates: [], referenceYear: 2026 })
    expect(result.ok && result.rows.map((row) => row.date)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
    ])
  })

  it('rejeita abas sem formato reconhecível ou sem lançamentos', () => {
    expect(
      parseSheetRows(
        [
          ['a', 'b'],
          ['c', 'd'],
        ],
        { templates: [], referenceYear: 2027 },
      ),
    ).toMatchObject({
      ok: false,
    })
    expect(
      parseSheetRows([['Funcionário', 'Data']], { templates: [], referenceYear: 2027 }),
    ).toMatchObject({ ok: false, error: 'Nenhum lançamento encontrado nesta aba.' })
  })
})

describe('arquivos não suportados', () => {
  it('rejeita .xls antigo, vazio e binário', async () => {
    const xls = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).buffer
    await expect(readWorkbook(xls, 'a.xls')).rejects.toThrow(/\.xls/)
    await expect(readWorkbook(new ArrayBuffer(0), 'a.csv')).rejects.toThrow(/vazio/)
    await expect(readWorkbook(new Uint8Array([1, 0, 2, 0]).buffer, 'a.bin')).rejects.toThrow(
      /não suportado/,
    )
    const brokenZip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 9, 9, 9, 9]).buffer
    await expect(readWorkbook(brokenZip, 'a.xlsx')).rejects.toThrow(/Não foi possível ler/)
  })
})
