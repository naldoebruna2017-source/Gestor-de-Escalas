import * as React from 'react'

import { Input } from '@/components/ui/input'
import { maskDate, maskTime } from '@/utils/masks'

type MaskedInputProps = Omit<React.ComponentProps<typeof Input>, 'onChange' | 'value' | 'type'> & {
  value: string
  onChange: (value: string) => void
}

/** Data no formato DD/MM/AAAA, independente do idioma do navegador. */
export function DateInput({ value, onChange, ...props }: MaskedInputProps) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="DD/MM/AAAA"
      maxLength={10}
      value={value}
      onChange={(event) => onChange(maskDate(event.target.value))}
      className="tabular-nums"
    />
  )
}

/** Horário 24h no formato HH:MM. */
export function TimeInput({ value, onChange, ...props }: MaskedInputProps) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="HH:MM"
      maxLength={5}
      value={value}
      onChange={(event) => onChange(maskTime(event.target.value))}
      className="tabular-nums"
    />
  )
}

/** Duração HH:MM (horas podem passar de 24, ex.: 44:00). */
export function DurationInput({ value, onChange, ...props }: MaskedInputProps) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="HH:MM"
      maxLength={6}
      value={value}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, '').slice(0, 5)
        onChange(digits.length <= 2 ? digits : `${digits.slice(0, -2)}:${digits.slice(-2)}`)
      }}
      className="tabular-nums"
    />
  )
}
