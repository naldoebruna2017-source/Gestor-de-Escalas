import { Badge } from '@/components/ui/badge'
import type { SchedulePeriod } from '@/services/schedules.service'

export function PeriodStatusBadge({ period }: { period: SchedulePeriod }) {
  if (period.status === 'archived') {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        Arquivada
      </Badge>
    )
  }
  if (period.status === 'draft') return <Badge variant="warning">Rascunho — não publicada</Badge>
  return (
    <div className="flex flex-wrap gap-1.5">
      <Badge variant="success">Publicada · v{period.published_version}</Badge>
      {period.has_unpublished_changes && <Badge variant="warning">Alterações não publicadas</Badge>}
    </div>
  )
}
