import { z } from 'zod'

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, { message: 'Informe o email.' })
    .pipe(z.email({ message: 'Email inválido.' })),
  password: z.string().min(1, { message: 'Informe a senha.' }),
})

export type LoginFormValues = z.infer<typeof loginSchema>
