import { z } from 'zod'

import { optionalId, optionalText, requiredText } from '@/schemas/common'

export const departmentSchema = z.object({
  name: requiredText('o nome', 1, 80),
  description: optionalText(500),
})

export type DepartmentFormInput = z.input<typeof departmentSchema>
export type DepartmentFormOutput = z.output<typeof departmentSchema>

export const positionSchema = z.object({
  name: requiredText('o nome', 1, 80),
  departmentId: optionalId,
  description: optionalText(500),
})

export type PositionFormInput = z.input<typeof positionSchema>
export type PositionFormOutput = z.output<typeof positionSchema>
