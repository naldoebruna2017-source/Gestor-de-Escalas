import { BarChart3 } from 'lucide-react'

import { ModulePlaceholder } from '@/components/common/ModulePlaceholder'

export default function ReportsPage() {
  return (
    <ModulePlaceholder
      title="Relatórios"
      description="Indicadores de jornada e conformidade."
      icon={BarChart3}
      phase="Fase 5"
      plannedFeatures={[
        'Horas planejadas × contratadas por funcionário',
        'Horas noturnas (22h–5h)',
        'Alertas de descanso entre jornadas (11h)',
        'Exportação para CSV/PDF',
      ]}
    />
  )
}
