import { useState } from 'react'
import { CheckCircle2, Copy, Loader2 } from 'lucide-react'

import { FormRootError } from '@/components/common/FormRootError'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useCopyPeriod } from '@/features/schedules/queries'
import { toUserMessage } from '@/lib/errors'
import type { CopyResult, SchedulePeriod } from '@/services/schedules.service'
import { formatDate } from '@/utils/datetime'
import { formatWeekRange } from '@/utils/week'

type CopyWeekDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  source: SchedulePeriod | null
  target: SchedulePeriod
  targetEntryCount: number
}

export function CopyWeekDialog({ open, onOpenChange, ...rest }: CopyWeekDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open && <CopyWeekContent onClose={() => onOpenChange(false)} {...rest} />}
      </DialogContent>
    </Dialog>
  )
}

function CopyWeekContent({
  source,
  target,
  targetEntryCount,
  onClose,
}: Omit<CopyWeekDialogProps, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const copy = useCopyPeriod()
  const [replace, setReplace] = useState(false)
  const [error, setError] = useState<string>()
  const [result, setResult] = useState<CopyResult | null>(null)
  const needsReplace = targetEntryCount > 0

  async function handleCopy() {
    if (!source) return
    setError(undefined)
    try {
      setResult(await copy.mutateAsync({ sourceId: source.id, targetId: target.id, replace }))
    } catch (cause) {
      setError(toUserMessage(cause))
    }
  }

  if (result) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Semana copiada</DialogTitle>
          <DialogDescription>
            Revise e ajuste apenas o que mudou antes de publicar.
          </DialogDescription>
        </DialogHeader>
        <Alert>
          <CheckCircle2 className="text-success" aria-hidden />
          <AlertTitle>{result.copied} lançamento(s) copiado(s)</AlertTitle>
          {result.removed > 0 && (
            <AlertDescription>
              {result.removed} lançamento(s) anteriores foram substituídos.
            </AlertDescription>
          )}
        </Alert>
        {result.skipped.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">Não copiados ({result.skipped.length})</p>
            <ul className="max-h-48 space-y-1 overflow-y-auto rounded-md border p-2 text-xs">
              {result.skipped.map((item, index) => (
                <li
                  key={`${item.employee}-${item.date}-${index}`}
                  className="flex justify-between gap-3"
                >
                  <span className="truncate">
                    {item.employee} · <span className="tabular-nums">{formatDate(item.date)}</span>
                  </span>
                  <span className="shrink-0 text-muted-foreground">{item.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <DialogFooter>
          <Button onClick={onClose}>Concluir</Button>
        </DialogFooter>
      </>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Copiar semana anterior</DialogTitle>
        <DialogDescription>
          Os lançamentos são copiados para os mesmos dias da semana. Depois, edite somente as
          diferenças.
        </DialogDescription>
      </DialogHeader>

      {source ? (
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-md border bg-background/40 p-3">
            <span className="text-muted-foreground">Origem</span>
            <span className="tabular-nums">
              {formatWeekRange(source.start_date, source.end_date)}
            </span>
            <span className="text-muted-foreground">Destino</span>
            <span className="tabular-nums">
              {formatWeekRange(target.start_date, target.end_date)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Funcionários desligados ou arquivados e lançamentos em conflito são ignorados e listados
            ao final.
          </p>
          {needsReplace && (
            <div className="flex items-start justify-between gap-3 rounded-lg border border-warning/40 bg-warning-muted p-3">
              <Label htmlFor="replace-week" className="block space-y-1 font-normal">
                <span className="block font-medium">
                  Substituir os {targetEntryCount} lançamentos desta semana
                </span>
                <span className="block text-xs text-muted-foreground">
                  Necessário para copiar sobre uma semana que já tem lançamentos.
                </span>
              </Label>
              <Switch id="replace-week" checked={replace} onCheckedChange={setReplace} />
            </div>
          )}
        </div>
      ) : (
        <Alert variant="warning">
          <AlertDescription>
            Não há escala cadastrada na semana anterior para copiar.
          </AlertDescription>
        </Alert>
      )}

      <FormRootError message={error} />
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          onClick={handleCopy}
          disabled={!source || copy.isPending || (needsReplace && !replace)}
        >
          {copy.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Copy aria-hidden />}
          Copiar
        </Button>
      </DialogFooter>
    </>
  )
}
