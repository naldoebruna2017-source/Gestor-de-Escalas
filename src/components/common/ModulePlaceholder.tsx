import type { LucideIcon } from 'lucide-react'
import { Construction } from 'lucide-react'

import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

type ModulePlaceholderProps = {
  title: string
  description: string
  icon: LucideIcon
  phase: string
  plannedFeatures: string[]
}

/**
 * Página de módulo ainda não implementado. Não simula funcionalidade:
 * apenas informa o escopo e a fase prevista no plano de desenvolvimento.
 */
export function ModulePlaceholder({
  title,
  description,
  icon: Icon,
  phase,
  plannedFeatures,
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      <Card>
        <CardHeader>
          <div className="flex items-start gap-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Icon className="size-5" aria-hidden />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Módulo em desenvolvimento</CardTitle>
                <Badge variant="special">
                  <Construction aria-hidden />
                  {phase}
                </Badge>
              </div>
              <CardDescription>
                Este módulo ainda não está disponível. Escopo previsto:
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 sm:grid-cols-2">
            {plannedFeatures.map((feature) => (
              <li
                key={feature}
                className="flex items-start gap-2 rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground"
              >
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-muted-foreground/60" />
                {feature}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
