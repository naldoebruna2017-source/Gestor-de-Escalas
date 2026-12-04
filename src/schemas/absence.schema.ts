import { z } from 'zod'

import { optionalText } from '@/schemas/common'
import { brDateToIso } from '@/utils/datetime'

export const ABSENCE_TYPES = [
  'vacation',
  'medical_leave',
  'day_off',
  'time_bank',
  'absence',
] as const

const requiredBrDate = z
  .string()
  .trim()
  .refine((value) => brDateToIso(value) !== null, {
    message: 'Data inválida. Use DD/MM/AAAA.',
    abort: true,
  })
  .transform((value) => brDateToIso(value) as string)

export const absenceSchema = z
  .object({
    employeeId: z.string().min(1, { message: 'Selecione o funcionário.' }),
    absenceType: z.enum(ABSENCE_TYPES),
    startDate: requiredBrDate,
    endDate: requiredBrDate,
    approveNow: z.boolean(),
    reason: optionalText(1000),
  })
  .superRefine((value, ctx) => {
    // Datas inválidas já foram reportadas no próprio campo.
    const iso = /^\d{4}-\d{2}-\d{2}$/
    if (!iso.test(value.startDate) || !iso.test(value.endDate)) return
    if (value.endDate < value.startDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'O término deve ser igual ou posterior ao início.',
      })
    }
  })

export type AbsenceFormInput = z.input<typeof absenceSchema>
export type AbsenceFormOutput = z.output<typeof absenceSchema>
