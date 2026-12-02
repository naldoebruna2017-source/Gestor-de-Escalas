import { z } from 'zod'

import { durationField, requiredText, timeField } from '@/schemas/common'

export const businessSettingsSchema = z
  .object({
    businessName: requiredText('o nome do estabelecimento', 1, 120),
    weekStartsOn: z.coerce.number().int().min(0).max(6),
    nightPeriodStart: timeField,
    nightPeriodEnd: timeField,
    standardDaily: durationField(60, 1440, 'Entre 01:00 e 24:00.'),
    maxDaily: durationField(60, 1440, 'Entre 01:00 e 24:00.'),
    standardWeekly: durationField(60, 10080, 'Entre 01:00 e 168:00.'),
    minRestBetweenShifts: durationField(0, 1440, 'Entre 00:00 e 24:00.'),
    breakRequiredAfter: durationField(0, 1440, 'Entre 00:00 e 24:00.'),
    minBreak: durationField(0, 240, 'Entre 00:00 e 04:00.'),
  })
  .superRefine((value, ctx) => {
    if (value.standardDaily > value.maxDaily) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxDaily'],
        message: 'O limite diário deve ser maior ou igual à jornada padrão.',
      })
    }
  })

export type BusinessSettingsFormInput = z.input<typeof businessSettingsSchema>
export type BusinessSettingsFormOutput = z.output<typeof businessSettingsSchema>
