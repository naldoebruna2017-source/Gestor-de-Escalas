import { Check } from 'lucide-react'

import { IDENTITY_COLORS } from '@/components/common/identity-colors'
import { cn } from '@/lib/utils'

type ColorPickerProps = {
  value: string
  onChange: (value: string) => void
  id?: string
}

export function ColorPicker({ value, onChange, id }: ColorPickerProps) {
  return (
    <div
      id={id}
      role="radiogroup"
      aria-label="Cor de identificação"
      className="flex flex-wrap gap-2"
    >
      <button
        type="button"
        role="radio"
        aria-checked={value === ''}
        aria-label="Sem cor"
        onClick={() => onChange('')}
        className={cn(
          'flex size-7 cursor-pointer items-center justify-center rounded-full border border-dashed text-[10px] text-muted-foreground transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          value === '' && 'ring-2 ring-ring ring-offset-2 ring-offset-card',
        )}
      >
        —
      </button>
      {IDENTITY_COLORS.map((color) => {
        const selected = value.toLowerCase() === color
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`Cor ${color}`}
            onClick={() => onChange(color)}
            style={{ backgroundColor: color }}
            className={cn(
              'flex size-7 cursor-pointer items-center justify-center rounded-full transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              selected && 'ring-2 ring-foreground ring-offset-2 ring-offset-card',
            )}
          >
            {selected && <Check className="size-3.5 text-black/70" aria-hidden />}
          </button>
        )
      })}
    </div>
  )
}
