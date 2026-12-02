import { useState } from 'react'
import { AlertTriangle, Loader2, Send } from 'lucide-react'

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
import { usePublishPeriod } from '@/features/schedules/queries'
import { toUserMessage } from '@/lib/errors'
import type { SchedulePeriod } from '@/services/schedules.service'
import type { ScheduleWarning } from '@/utils/schedule-rules'
import { formatWeekRange } from '@/utils/week'

type PublishDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  period: SchedulePeriod
  entryCount: number
  employeeCount: number
  linkedEmployeeCount: number
  warnings: ScheduleWarning[]
  employeeNames: Map<string, string>
}

const MAX_LISTED = 8

export function PublishDialog({ open, onOpenChange, ...rest }: PublishDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open && <PublishContent onClose={() => onOpenChange(false)} {...rest} />}
      </DialogContent>
    </Dialog>
  )
}

function PublishContent({
  period,
  entryCount,
  employeeCount,
  linkedEmployeeCount,
  warnings,
  employeeNames,
  onClose,
}: Omit<PublishDialogProps, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const publish = usePublishPeriod()
  const [error, setError] = useState<string>()
  const nextVersion = period.published_version + 1
  const blocking = warnings.filter((warning) => warning.severity === 'warning')

  async function handlePublish() {
    setError(undefined)
    try {
      await publish.mutateAsync(period.id)
      onClose()
    } catch (cause) {
      setError(toUserMessage(cause))
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Publicar escala</DialogTitle>
        <DialogDescription>
          Semana de {formatWeekRange(period.start_date, period.end_date)} · versão {nextVersion}
        </DialogDescription>
      </DialogHeader>

      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          ['Lançamentos', entryCount],
          ['Funcionários', employeeCount],
          ['Serão notificados', linkedEmployeeCount],
        ].map(([label, value]) => (
          <div key={label} className="rounded-md border bg-background/40 p-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      {blocking.length > 0 ? (
        <Alert variant="warning">
          <AlertTriangle aria-hidden />
          <AlertTitle>{blocking.length} alerta(s) da CLT</AlertTitle>
          <AlertDescription>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {blocking.slice(0, MAX_LISTED).map((warning) => (
                <li key={`${warning.employeeId}-${warning.code}-${warning.date ?? ''}`}>
                  <strong className="text-foreground">
                    {employeeNames.get(warning.employeeId) ?? 'Funcionário'}:
                  </strong>{' '}
                  {warning.message}
                </li>
              ))}
            </ul>
            {blocking.length > MAX_LISTED && <p>e mais {blocking.length - MAX_LISTED}…</p>}
            <p className="mt-1">
              A publicação é permitida; confira se os casos estão amparados por acordo.
            </p>
          </AlertDescription>
        </Alert>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nenhum alerta da CLT encontrado nesta semana.
        </p>
      )}

      <p className="text-xs text-muted-foreground">
        Os funcionários passam a ver esta versão. Alterações posteriores ficam no rascunho até a
        próxima publicação.
      </p>

      <FormRootError message={error} />
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button onClick={handlePublish} disabled={publish.isPending}>
          {publish.isPending ? (
            <Loader2 className="animate-spin" aria-hidden />
          ) : (
            <Send aria-hidden />
          )}
          Publicar versão {nextVersion}
        </Button>
      </DialogFooter>
    </>
  )
}
