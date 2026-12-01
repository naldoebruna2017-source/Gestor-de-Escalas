import { Users } from 'lucide-react'

import { ModulePlaceholder } from '@/components/common/ModulePlaceholder'

export default function EmployeesPage() {
  return (
    <ModulePlaceholder
      title="Funcionários"
      description="Cadastro da equipe, setores e cargos."
      icon={Users}
      phase="Fase 2"
      plannedFeatures={[
        'Cadastro, edição e desligamento (exclusão lógica)',
        'Setores e cargos',
        'Carga horária contratual semanal',
        'Vínculo opcional com login do funcionário',
      ]}
    />
  )
}
