import { z } from 'zod'

import { optionalId, requiredText } from '@/schemas/common'

export const MIN_PASSWORD_LENGTH = 10

/** Mesma política do Supabase Auth e da Edge Function admin-users. */
export const passwordField = z
  .string()
  .min(MIN_PASSWORD_LENGTH, { message: `Mínimo de ${MIN_PASSWORD_LENGTH} caracteres.` })
  .max(72, { message: 'Máximo de 72 caracteres.' })
  .refine((value) => /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value), {
    message: 'Use letras maiúsculas, minúsculas e números.',
  })

export const APP_ROLES = ['admin', 'manager', 'employee'] as const

export const createUserSchema = z
  .object({
    mode: z.enum(['invite', 'password']),
    fullName: requiredText('Nome completo', 2, 120),
    email: z
      .string()
      .trim()
      .pipe(z.email({ message: 'Email inválido.' })),
    role: z.enum(APP_ROLES),
    employeeId: optionalId,
    temporaryPassword: z.string(),
  })
  .superRefine((value, ctx) => {
    if (value.mode !== 'password') return
    const result = passwordField.safeParse(value.temporaryPassword)
    if (!result.success) {
      ctx.addIssue({
        code: 'custom',
        path: ['temporaryPassword'],
        message: result.error.issues[0]?.message ?? 'Senha inválida.',
      })
    }
  })

export type CreateUserFormInput = z.input<typeof createUserSchema>
export type CreateUserFormOutput = z.output<typeof createUserSchema>

export const temporaryPasswordSchema = z.object({ temporaryPassword: passwordField })
export type TemporaryPasswordForm = z.infer<typeof temporaryPasswordSchema>

export const setPasswordSchema = z
  .object({
    password: passwordField,
    confirmation: z.string(),
  })
  .refine((value) => value.password === value.confirmation, {
    path: ['confirmation'],
    message: 'As senhas não conferem.',
  })

export type SetPasswordForm = z.infer<typeof setPasswordSchema>

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .pipe(z.email({ message: 'Email inválido.' })),
})
export type ForgotPasswordForm = z.infer<typeof forgotPasswordSchema>
