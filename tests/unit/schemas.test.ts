import { describe, expect, it } from 'vitest'

import { businessSettingsSchema } from '@/schemas/business-settings.schema'
import { positionSchema } from '@/schemas/department.schema'
import { employeeSchema, type EmployeeFormInput } from '@/schemas/employee.schema'
import { shiftTemplateSchema } from '@/schemas/shift-template.schema'
import { createUserSchema, setPasswordSchema } from '@/schemas/user.schema'

const employeeBase: EmployeeFormInput = {
  fullName: '  Maria Souza ',
  displayName: '',
  registrationCode: ' 0042 ',
  establishment: ' Tokyo Centro ',
  email: 'MARIA@BAR.COM',
  phone: '',
  departmentId: 'none',
  positionId: '',
  status: 'active',
  hireDate: '01/03/2025',
  terminationDate: '',
  contractWeekly: '36:00',
  color: '#3FA863',
  profileId: 'none',
  notes: '',
}

function issuesOf(result: {
  success: boolean
  error?: { issues: Array<{ path: PropertyKey[]; message: string }> }
}) {
  return Object.fromEntries(
    (result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]),
  )
}

describe('employeeSchema', () => {
  it('normaliza e converte para o formato do banco', () => {
    const result = employeeSchema.parse(employeeBase)
    expect(result).toMatchObject({
      fullName: 'Maria Souza',
      displayName: null,
      registrationCode: '0042',
      establishment: 'Tokyo Centro',
      email: 'maria@bar.com',
      departmentId: null,
      positionId: null,
      hireDate: '2025-03-01',
      terminationDate: null,
      contractWeekly: 2160,
      color: '#3fa863',
      profileId: null,
    })
  })

  it('valida datas DD/MM/AAAA e carga semanal', () => {
    const result = employeeSchema.safeParse({
      ...employeeBase,
      hireDate: '31/02/2025',
      contractWeekly: '45:00',
    })
    const issues = issuesOf(result)
    expect(issues.hireDate).toMatch(/Data inválida/)
    expect(issues.contractWeekly).toMatch(/44:00/)
  })

  it('exige data de desligamento posterior à admissão', () => {
    expect(
      issuesOf(employeeSchema.safeParse({ ...employeeBase, status: 'terminated' })).terminationDate,
    ).toBe('Informe a data de desligamento.')
    expect(
      issuesOf(
        employeeSchema.safeParse({
          ...employeeBase,
          status: 'terminated',
          terminationDate: '01/01/2025',
        }),
      ).terminationDate,
    ).toMatch(/posterior/)
  })
})

describe('shiftTemplateSchema', () => {
  const base = {
    name: 'Noite',
    code: '',
    startTime: '22:00',
    endTime: '04:00',
    breakMinutes: '60',
    isSpecial: false,
    isActive: true,
    color: '',
    departmentId: 'none',
  }

  it('aceita turno que atravessa a meia-noite', () => {
    expect(shiftTemplateSchema.parse(base)).toMatchObject({
      breakMinutes: 60,
      code: null,
      departmentId: null,
    })
  })

  it('rejeita intervalo maior que a jornada e horários iguais/inválidos', () => {
    expect(
      issuesOf(shiftTemplateSchema.safeParse({ ...base, endTime: '23:00' })).breakMinutes,
    ).toMatch(/menor/)
    expect(issuesOf(shiftTemplateSchema.safeParse({ ...base, endTime: '22:00' })).endTime).toMatch(
      /igual/,
    )
    expect(
      issuesOf(shiftTemplateSchema.safeParse({ ...base, startTime: '25:00' })).startTime,
    ).toMatch(/24h/)
  })
})

describe('positionSchema', () => {
  it('converte setor vazio em null', () => {
    expect(positionSchema.parse({ name: 'Garçom', departmentId: 'none', description: '' })).toEqual(
      {
        name: 'Garçom',
        departmentId: null,
        description: null,
      },
    )
  })
})

describe('businessSettingsSchema', () => {
  const base = {
    businessName: 'Bar',
    weekStartsOn: 1,
    nightPeriodStart: '22:00',
    nightPeriodEnd: '05:00',
    standardDaily: '08:00',
    maxDaily: '10:00',
    standardWeekly: '44:00',
    minRestBetweenShifts: '11:00',
    breakRequiredAfter: '06:00',
    minBreak: '01:00',
  }

  it('converte durações para minutos', () => {
    expect(businessSettingsSchema.parse(base)).toMatchObject({
      standardDaily: 480,
      maxDaily: 600,
      standardWeekly: 2640,
      minRestBetweenShifts: 660,
    })
  })

  it('exige limite diário maior ou igual à jornada padrão', () => {
    expect(
      issuesOf(businessSettingsSchema.safeParse({ ...base, maxDaily: '07:00' })).maxDaily,
    ).toMatch(/limite/)
  })
})

describe('esquemas de usuário', () => {
  const base = {
    mode: 'invite' as const,
    fullName: 'Nova Pessoa',
    email: 'nova@bar.com',
    role: 'employee' as const,
    employeeId: 'none',
    temporaryPassword: '',
  }

  it('não exige senha no convite e exige senha forte no modo senha', () => {
    expect(createUserSchema.safeParse(base).success).toBe(true)
    expect(
      issuesOf(createUserSchema.safeParse({ ...base, mode: 'password' })).temporaryPassword,
    ).toMatch(/10/)
    expect(
      createUserSchema.safeParse({ ...base, mode: 'password', temporaryPassword: 'SenhaForte123' })
        .success,
    ).toBe(true)
  })

  it('confirma a nova senha', () => {
    expect(
      issuesOf(
        setPasswordSchema.safeParse({ password: 'SenhaForte123', confirmation: 'Outra123456' }),
      ).confirmation,
    ).toMatch(/não conferem/)
    expect(
      setPasswordSchema.safeParse({ password: 'SenhaForte123', confirmation: 'SenhaForte123' })
        .success,
    ).toBe(true)
  })
})

describe('validação de formato interrompe a cadeia', () => {
  it('reporta uma única mensagem para duração mal formatada', () => {
    const result = businessSettingsSchema.safeParse({
      businessName: 'Bar',
      weekStartsOn: 1,
      nightPeriodStart: '22:00',
      nightPeriodEnd: '05:00',
      standardDaily: '8h',
      maxDaily: '10:00',
      standardWeekly: '44:00',
      minRestBetweenShifts: '11:00',
      breakRequiredAfter: '06:00',
      minBreak: '01:00',
    })
    const messages = result.error?.issues.filter((issue) => issue.path[0] === 'standardDaily')
    expect(messages?.map((issue) => issue.message)).toEqual(['Use o formato HH:MM.'])
  })
})
