import { useState } from 'react'
import { AlertTriangle, ChevronDown, Info } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { ScheduleWarning } from '@/utils/schedule-rules'

export function WarningsPanel({
  warnings,
  employeeNames,
}: {
  warnings: ScheduleWarning[]
  employeeNames: Map<string, string>
}) {
  const [expanded, setExpanded] = useState(false)
  if (warnings.length === 0) return null

  const warningCount = warnings.filter((warning) => warning.severity === 'warning').length
  const infoCount = warnings.length - warningCount

  return (
    <section
      aria-label="Alertas da CLT"
      className="rounded-lg border border-warning/30 bg-warning-muted/60 px-4 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm">
          <AlertTriangle className="size-4 text-warning" aria-hidden />
          <span>
            <strong>{warningCount}</strong> alerta(s) da CLT
            {infoCount > 0 && (
              <span className="text-muted-foreground"> · {infoCount} observação(ões)</span>
            )}
          </span>
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="print:hidden"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
        >
          {expanded ? 'Ocultar' : 'Ver detalhes'}
          <ChevronDown
            className={cn('transition-transform', expanded && 'rotate-180')}
            aria-hidden
          />
        </Button>
      </div>
      {/* Recolhida na tela; sempre visível na impressão. */}
      <ul className={cn('mt-2 space-y-1.5 text-sm', !expanded && 'hidden print:block')}>
        {warnings.map((warning) => (
          <li
            key={`${warning.employeeId}-${warning.code}-${warning.date ?? ''}`}
            className="flex items-start gap-2"
          >
            {warning.severity === 'warning' ? (
              <AlertTriangle
                className="mt-0.5 size-3.5 shrink-0 text-warning"
                aria-label="Alerta"
              />
            ) : (
              <Info className="mt-0.5 size-3.5 shrink-0 text-special" aria-label="Observação" />
            )}
            <span>
              <strong>{employeeNames.get(warning.employeeId) ?? 'Funcionário'}:</strong>{' '}
              {warning.message}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
