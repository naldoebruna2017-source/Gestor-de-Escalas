import { useState } from 'react'
import { Check, Copy, Eye, EyeOff, Wand2 } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { generateTemporaryPassword } from '@/utils/password'

type PasswordFieldProps = Omit<
  React.ComponentProps<typeof Input>,
  'value' | 'onChange' | 'type'
> & {
  value: string
  onChange: (value: string) => void
}

/** Campo de senha temporária com geração, exibição e cópia. */
export function TemporaryPasswordInput({ value, onChange, ...props }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('Não foi possível copiar. Selecione e copie manualmente.')
    }
  }

  return (
    <div className="flex gap-2">
      <div className="relative flex-1">
        <Input
          {...props}
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="pr-9 font-mono"
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground"
          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => {
          onChange(generateTemporaryPassword())
          setVisible(true)
        }}
        aria-label="Gerar senha"
        title="Gerar senha"
      >
        <Wand2 aria-hidden />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={copy}
        disabled={!value}
        aria-label="Copiar senha"
        title="Copiar senha"
      >
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      </Button>
    </div>
  )
}
