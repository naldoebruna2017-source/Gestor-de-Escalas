import { UserRound } from 'lucide-react'

import { ModulePlaceholder } from '@/components/common/ModulePlaceholder'

export default function MySchedulePage() {
  return (
    <ModulePlaceholder
      title="Minha escala"
      description="Seus horários publicados pela gerência."
      icon={UserRound}
      phase="Fase 4"
      plannedFeatures={[
        'Escala publicada da semana atual e próximas',
        'Folgas, férias e ausências registradas',
        'Notificações de publicação e alterações',
      ]}
    />
  )
}
