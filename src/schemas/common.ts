import { z } from 'zod'

import { brDateToIso, isValidTime } from '@/utils/datetime'
import { parseDuration } from '@/utils/masks'

/** Texto obrigatório com limites (espaços nas pontas removidos). */
export const requiredText = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, {
      message: min <= 1 ? `Informe ${label}.` : `${label} deve ter ao menos ${min} caracteres.`,
    })
    .max(max, { message: `Máximo de ${max} caracteres.` })

/** Texto opcional: string vazia vira null. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: `Máximo de ${max} caracteres.` })
    .transform((value) => (value === '' ? null : value))

/** Id opcional vindo de um select ('' ou 'none' → null). */
export const optionalId = z
  .string()
  .transform((value) => (value === '' || value === 'none' ? null : value))

/** Data opcional digitada como DD/MM/AAAA → 'YYYY-MM-DD' | null. */
export const optionalBrDate = z
  .string()
  .trim()
  .refine((value) => value === '' || brDateToIso(value) !== null, {
    message: 'Data inválida. Use DD/MM/AAAA.',
    abort: true,
  })
  .transform((value) => (value === '' ? null : brDateToIso(value)))

/** Horário 24h obrigatório HH:MM. */
export const timeField = z
  .string()
  .trim()
  .refine(isValidTime, { message: 'Horário inválido. Use HH:MM (24h).' })

/** Duração HH:MM → minutos. */
export const durationField = (minMinutes: number, maxMinutes: number, label: string) =>
  z
    .string()
    .trim()
    .refine((value) => parseDuration(value) !== null, {
      message: 'Use o formato HH:MM.',
      abort: true,
    })
    .transform((value) => parseDuration(value) as number)
    .refine((minutes) => minutes >= minMinutes && minutes <= maxMinutes, {
      message: label,
    })

export const optionalHexColor = z
  .string()
  .refine((value) => value === '' || /^#[0-9a-fA-F]{6}$/.test(value), { message: 'Cor inválida.' })
  .transform((value) => (value === '' ? null : value.toLowerCase()))

export const optionalEmail = z
  .string()
  .trim()
  .refine((value) => value === '' || z.email().safeParse(value).success, {
    message: 'Email inválido.',
  })
  .transform((value) => (value === '' ? null : value.toLowerCase()))
