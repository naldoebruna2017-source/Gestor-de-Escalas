import { Building, Network, ShieldCheck } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'

import { PageHeader } from '@/components/common/PageHeader'
import { QueryErrorAlert } from '@/components/common/QueryErrorAlert'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/features/auth/use-auth'
import { OrganizationSettings } from '@/features/organization/OrganizationSettings'
import { BusinessSettingsForm } from '@/features/settings/BusinessSettingsForm'
import { BusinessSettingsView } from '@/features/settings/BusinessSettingsView'
import { useBusinessSettings } from '@/features/settings/use-business-settings'
import { UsersSettings } from '@/features/users/UsersSettings'

const TABS = ['estabelecimento', 'organizacao', 'usuarios'] as const
type Tab = (typeof TABS)[number]

export default function SettingsPage() {
  const { role } = useAuth()
  const isAdmin = role === 'admin'
  const settings = useBusinessSettings()
  const [params, setParams] = useSearchParams()

  const requested = params.get('aba') as Tab | null
  const available: Tab[] = isAdmin ? [...TABS] : ['estabelecimento', 'organizacao']
  const tab: Tab = requested && available.includes(requested) ? requested : 'estabelecimento'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configurações"
        description="Estabelecimento, estrutura organizacional e acessos."
      />

      <Tabs value={tab} onValueChange={(value) => setParams({ aba: value }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="estabelecimento">
            <Building aria-hidden />
            Estabelecimento
          </TabsTrigger>
          <TabsTrigger value="organizacao">
            <Network aria-hidden />
            Setores e cargos
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="usuarios">
              <ShieldCheck aria-hidden />
              Usuários
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="estabelecimento">
          {settings.error ? (
            <QueryErrorAlert error={settings.error} onRetry={() => settings.refetch()} />
          ) : settings.isPending ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Skeleton className="h-64" />
              <Skeleton className="h-64" />
            </div>
          ) : settings.data ? (
            isAdmin ? (
              <BusinessSettingsForm settings={settings.data} />
            ) : (
              <BusinessSettingsView settings={settings.data} />
            )
          ) : (
            <p className="text-sm text-muted-foreground">Nenhuma configuração encontrada.</p>
          )}
        </TabsContent>
        <TabsContent value="organizacao">
          <OrganizationSettings />
        </TabsContent>
        {isAdmin && (
          <TabsContent value="usuarios">
            <UsersSettings />
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}
