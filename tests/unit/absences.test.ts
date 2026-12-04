import { describe, expect, it } from 'vitest'

import { absenceSchema } from '@/schemas/absence.schema'
import { documentPath, validateDocument } from '@/services/absences.service'

describe('comprovantes de ausência', () => {
  it('monta o caminho na pasta do funcionário e higieniza o nome do arquivo', () => {
    expect(documentPath('emp-1', 'abs-1', 'Atestado Médico (João).PDF', 1700000000000)).toBe(
      'emp-1/abs-1/1700000000000-Atestado-Medico-Joao-.PDF',
    )
    expect(documentPath('e', 'a', '../../etc/passwd', 1)).toBe('e/a/1-..-..-etc-passwd')
  })

  it('aceita PDF e imagens de até 5 MB', () => {
    const file = (type: string, size: number) => new File([new Uint8Array(size)], 'x', { type })
    expect(validateDocument(file('application/pdf', 1000))).toBeNull()
    expect(validateDocument(file('image/png', 5 * 1024 * 1024))).toBeNull()
    expect(validateDocument(file('image/png', 5 * 1024 * 1024 + 1))).toMatch(/5 MB/)
    expect(validateDocument(file('application/zip', 10))).toMatch(/PDF/)
  })
})

describe('absenceSchema', () => {
  const base = {
    employeeId: 'e1',
    absenceType: 'vacation' as const,
    startDate: '01/02/2027',
    endDate: '10/02/2027',
    approveNow: true,
    reason: '',
  }

  it('converte datas DD/MM/AAAA', () => {
    expect(absenceSchema.parse(base)).toMatchObject({
      startDate: '2027-02-01',
      endDate: '2027-02-10',
      reason: null,
    })
  })

  it('exige término após o início e funcionário', () => {
    const result = absenceSchema.safeParse({ ...base, employeeId: '', endDate: '31/01/2027' })
    const messages = result.error?.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`)
    expect(messages).toContain('employeeId:Selecione o funcionário.')
    expect(messages).toContain('endDate:O término deve ser igual ou posterior ao início.')
  })

  it('não gera erro de ordem quando a data é inválida', () => {
    const result = absenceSchema.safeParse({ ...base, startDate: '31/02/2027' })
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['startDate'])
  })
})
