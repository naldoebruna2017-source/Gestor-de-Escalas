import { z } from 'zod'

import {
  durationField,
  optionalBrDate,
  optionalEmail,
  optionalHexColor,
  optionalId,
  optionalText,
  requiredText,
} from '@/schemas/common'

export const EMPLOYMENT_STATUSES = ['active', 'on_leave', 'terminated'] as const

export const employeeSchema = z
  .object({
    fullName: requiredText('Nome completo', 2, 120),
    displayName: optionalText(40),
    registrationCode: optionalText(30),
    establishment: optionalText(80),
    email: optionalEmail,
    phone: optionalText(20),
    departmentId: optionalId,
    positionId: optionalId,
    status: z.enum(EMPLOYMENT_STATUSES),
    hireDate: optionalBrDate,
    terminationDate: optionalBrDate,
    contractWeekly: durationField(60, 2640, 'A carga semanal deve estar entre 01:00 e 44:00.'),
    color: optionalHexColor,
    profileId: optionalId,
    notes: optionalText(1000),
  })
  .superRefine((value, ctx) => {
    if (value.status === 'terminated' && !value.terminationDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['terminationDate'],
        message: 'Informe a data de desligamento.',
      })
    }
    if (value.hireDate && value.terminationDate && value.terminationDate < value.hireDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['terminationDate'],
        message: 'O desligamento deve ser posterior à admissão.',
      })
    }
  })

export type EmployeeFormInput = z.input<typeof employeeSchema>
export type EmployeeFormOutput = z.output<typeof employeeSchema>
