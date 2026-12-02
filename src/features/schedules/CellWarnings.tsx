import { AlertTriangle, Info } from 'lucide-react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { ScheduleWarning } from '@/utils/schedule-rules'

export function CellWarnings({ warnings }: { warnings: ScheduleWarning[] | undefined }) {
  if (!warnings?.length) return null
  const hasWarning = warnings.some((warning) => warning.severity === 'warning')
  const Icon = hasWarning ? AlertTriangle : Info
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="flex size-5 shrink-0 cursor-help items-center justify-center rounded focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label={`${warnings.length} alerta(s): ${warnings.map((warning) => warning.message).join(' ')}`}
        >
          <Icon
            className={hasWarning ? 'size-3.5 text-warning' : 'size-3.5 text-special'}
            aria-hidden
          />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs">
        <ul className="space-y-1 text-left">
          {warnings.map((warning) => (
            <li key={`${warning.code}-${warning.message}`}>{warning.message}</li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  )
}
