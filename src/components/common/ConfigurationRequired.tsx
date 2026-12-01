import { Settings2 } from 'lucide-react'

import { BrandMark } from '@/components/common/BrandMark'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

/** Exibida quando as variáveis de ambiente do Supabase estão ausentes ou inválidas. */
export function ConfigurationRequired({ issues }: { issues: string[] }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-lg space-y-6">
        <BrandMark />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings2 className="size-5 text-warning" aria-hidden />
              Configuração necessária
            </CardTitle>
            <CardDescription>
              A conexão com o Supabase não está configurada. Crie o arquivo{' '}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">.env.local</code> a partir de{' '}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">.env.example</code> (ou defina
              as variáveis no painel da Vercel) e reinicie a aplicação.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {issues.map((issue) => (
                <li
                  key={issue}
                  className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive"
                >
                  {issue}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
