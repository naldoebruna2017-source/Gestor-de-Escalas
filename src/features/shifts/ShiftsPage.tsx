import { Clock } from 'lucide-react'

import { ModulePlaceholder } from '@/components/common/ModulePlaceholder'

export default function ShiftsPage() {
  return (
    <ModulePlaceholder
      title="Turnos"
      description="Modelos de turno reutilizáveis na escala."
      icon={Clock}
      phase="Fase 2"
      plannedFeatures={[
        'Horário de início e término (24h)',
        'Intervalo e duração líquida calculada',
        'Turnos noturnos e horários especiais',
        'Ativação/desativação sem perder histórico',
      ]}
    />
  )
}
