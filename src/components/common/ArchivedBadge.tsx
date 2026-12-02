import { Archive } from 'lucide-react'

import { Badge } from '@/components/ui/badge'

export function ArchivedBadge() {
  return (
    <Badge variant="outline" className="text-muted-foreground">
      <Archive aria-hidden />
      Arquivado
    </Badge>
  )
}
