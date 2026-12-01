import { isRouteErrorResponse, useRouteError } from 'react-router-dom'

import { Button } from '@/components/ui/button'

/** Fronteira de erro das rotas: evita tela em branco em falhas inesperadas. */
export default function RouteErrorPage() {
  const error = useRouteError()
  const message = isRouteErrorResponse(error)
    ? `${error.status} — ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Erro inesperado.'

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-center">
      <div className="space-y-1">
        <h1 className="text-lg font-semibold">Algo deu errado</h1>
        <p className="max-w-md text-sm break-words text-muted-foreground">{message}</p>
      </div>
      <Button variant="outline" onClick={() => window.location.assign('/')}>
        Recarregar
      </Button>
    </main>
  )
}
