import { FlaskConical } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'

/** Aviso exibido sempre que a tela usa dados de demonstração. */
export function DemoDataNotice() {
  return (
    <Alert variant="warning">
      <FlaskConical aria-hidden />
      <AlertTitle>Dados de demonstração</AlertTitle>
      <AlertDescription>
        Os números e nomes desta tela são fictícios e servem apenas para validar o layout. Serão
        substituídos por dados reais do banco quando os módulos de funcionários e escalas forem
        concluídos.
      </AlertDescription>
    </Alert>
  )
}

export function DemoBadge() {
  return (
    <Badge variant="warning" className="font-normal">
      Demonstração
    </Badge>
  )
}
