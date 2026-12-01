import { CalendarDays } from 'lucide-react'

import { ModulePlaceholder } from '@/components/common/ModulePlaceholder'

export default function SchedulesPage() {
  return (
    <ModulePlaceholder
      title="Escalas"
      description="Planejamento semanal por funcionário e data."
      icon={CalendarDays}
      phase="Fase 3"
      plannedFeatures={[
        'Grade semanal funcionário × dia',
        'Jornadas noturnas que atravessam a meia-noite',
        'Copiar semana anterior e editar apenas as diferenças',
        'Rascunho independente da publicação',
        'Publicação versionada com notificação aos funcionários',
        'Histórico de alterações por lançamento',
      ]}
    />
  )
}
