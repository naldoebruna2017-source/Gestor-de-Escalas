import { z } from 'zod'

import { optionalId, optionalText } from '@/schemas/common'
import { isValidTime, shiftDurationMinutes } from '@/utils/datetime'

export const ENTRY_TYPES = [
  'work',
  'day_off',
  'bonus_day_off',
  'vacation',
  'medical_leave',
  'absence',
  'time_bank',
] as const

export const scheduleEntrySchema = z
  .object({
    entryType: z.enum(ENTRY_TYPES),
    shiftTemplateId: optionalId,
    startTime: z.string().trim(),
    endTime: z.string().trim(),
    breakMinutes: z.coerce
      .number({ message: 'Informe o intervalo em minutos.' })
      .int({ message: 'Use minutos inteiros.' })
      .min(0, { message: 'O intervalo não pode ser negativo.' })
      .max(240, { message: 'Intervalo máximo de 240 minutos.' }),
    isSpecial: z.boolean(),
    notes: optionalText(500),
    /** Datas adicionais (mesma semana) que recebem o mesmo lançamento. */
    repeatDates: z.array(z.string()),
  })
  .superRefine((value, ctx) => {
    if (value.entryType !== 'work') return
    const startOk = isValidTime(value.startTime)
    const endOk = isValidTime(value.endTime)
    if (!startOk)
      ctx.addIssue({
        code: 'custom',
        path: ['startTime'],
        message: 'Horário inválido. Use HH:MM (24h).',
      })
    if (!endOk)
      ctx.addIssue({
        code: 'custom',
        path: ['endTime'],
        message: 'Horário inválido. Use HH:MM (24h).',
      })
    if (!startOk || !endOk) return
    if (value.startTime === value.endTime) {
      ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'Término igual ao início.' })
      return
    }
    if (value.breakMinutes >= shiftDurationMinutes(value.startTime, value.endTime)) {
      ctx.addIssue({
        code: 'custom',
        path: ['breakMinutes'],
        message: 'O intervalo deve ser menor que a duração da jornada.',
      })
    }
  })

export type ScheduleEntryFormInput = z.input<typeof scheduleEntrySchema>
export type ScheduleEntryFormOutput = z.output<typeof scheduleEntrySchema>

/** Campos do banco derivados do formulário (sem período/funcionário/data). */
export function toEntryFields(values: ScheduleEntryFormOutput) {
  const isWork = values.entryType === 'work'
  return {
    entry_type: values.entryType,
    shift_template_id: isWork ? values.shiftTemplateId : null,
    start_time: isWork ? values.startTime : null,
    end_time: isWork ? values.endTime : null,
    break_minutes: isWork ? values.breakMinutes : 0,
    is_special: isWork ? values.isSpecial : false,
    notes: values.notes,
  }
}
