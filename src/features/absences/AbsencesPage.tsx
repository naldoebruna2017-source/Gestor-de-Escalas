import { CalendarOff } from 'lucide-react'

import { ModulePlaceholder } from '@/components/common/ModulePlaceholder'

export default function AbsencesPage() {
  return (
    <ModulePlaceholder
      title="Folgas e ausências"
      description="Folgas, férias, atestados, faltas e banco de horas."
      icon={CalendarOff}
      phase="Fase 4"
      plannedFeatures={[
        'Lançamento por intervalo de datas',
        'Aprovação e cancelamento com auditoria',
        'Bloqueio de sobreposição de ausências',
        'Anexo de atestado (Supabase Storage)',
      ]}
    />
  )
}
