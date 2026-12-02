import { z } from 'zod'

import {
  optionalHexColor,
  optionalId,
  optionalText,
  requiredText,
  timeField,
} from '@/schemas/common'
import { isValidTime, shiftDurationMinutes } from '@/utils/datetime'

export const shiftTemplateSchema = z
  .object({
    name: requiredText('o nome', 1, 60),
    code: optionalText(10),
    startTime: timeField,
    endTime: timeField,
    breakMinutes: z.coerce
      .number({ message: 'Informe o intervalo em minutos.' })
      .int({ message: 'Use minutos inteiros.' })
      .min(0, { message: 'O intervalo não pode ser negativo.' })
      .max(240, { message: 'Intervalo máximo de 240 minutos.' }),
    isSpecial: z.boolean(),
    isActive: z.boolean(),
    color: optionalHexColor,
    departmentId: optionalId,
  })
  .superRefine((value, ctx) => {
    // Refinamentos de campo não interrompem este bloco: horários inválidos
    // já foram reportados e não devem chegar ao cálculo de duração.
    if (!isValidTime(value.startTime) || !isValidTime(value.endTime)) return
    if (value.startTime === value.endTime) {
      ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'Término igual ao início.' })
      return
    }
    if (value.breakMinutes >= shiftDurationMinutes(value.startTime, value.endTime)) {
      ctx.addIssue({
        code: 'custom',
        path: ['breakMinutes'],
        message: 'O intervalo deve ser menor que a duração do turno.',
      })
    }
  })

export type ShiftTemplateFormInput = z.input<typeof shiftTemplateSchema>
export type ShiftTemplateFormOutput = z.output<typeof shiftTemplateSchema>
