import { AlertCircle, Info } from 'lucide-react'

import { PageHeader } from '@/components/common/PageHeader'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useBusinessSettings } from '@/features/settings/use-business-settings'
import { formatDateTime, formatDuration, formatTime } from '@/utils/datetime'

const WEEKDAYS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
]

function SettingRow({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-0.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div>
        <dt className="text-sm font-medium">{label}</dt>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <dd className="text-sm text-muted-foreground tabular-nums">{value}</dd>
    </div>
  )
}

export default function SettingsPage() {
  const { data, isPending, error } = useBusinessSettings()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configurações"
        description="Parâmetros do estabelecimento e da jornada (CLT)."
      />

      <Alert variant="info">
        <Info aria-hidden />
        <AlertTitle>Somente leitura nesta versão</AlertTitle>
        <AlertDescription>
          A edição das configurações será liberada para administradores na Fase 2.
        </AlertDescription>
      </Alert>

      {error && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden />
          <AlertTitle>Não foi possível carregar as configurações</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="gap-2">
          <CardHeader>
            <CardTitle>Estabelecimento</CardTitle>
            <CardDescription>Identificação e localização.</CardDescription>
          </CardHeader>
          <CardContent>
            {isPending ? (
              <SettingsSkeleton rows={3} />
            ) : data ? (
              <dl className="divide-y">
                <SettingRow label="Nome" value={data.business_name} />
                <SettingRow label="Fuso horário" value={data.timezone} />
                <SettingRow label="Início da semana" value={WEEKDAYS[data.week_starts_on] ?? '—'} />
                <SettingRow label="Última atualização" value={formatDateTime(data.updated_at)} />
              </dl>
            ) : (
              !error && (
                <p className="text-sm text-muted-foreground">Nenhuma configuração encontrada.</p>
              )
            )}
          </CardContent>
        </Card>

        <Card className="gap-2">
          <CardHeader>
            <CardTitle>Jornada de trabalho</CardTitle>
            <CardDescription>Limites usados nas validações da escala.</CardDescription>
          </CardHeader>
          <CardContent>
            {isPending ? (
              <SettingsSkeleton rows={6} />
            ) : data ? (
              <dl className="divide-y">
                <SettingRow
                  label="Jornada diária padrão"
                  value={formatDuration(data.standard_daily_work_minutes)}
                />
                <SettingRow
                  label="Limite diário"
                  value={formatDuration(data.max_daily_work_minutes)}
                  hint="Inclui horas extras (art. 59)"
                />
                <SettingRow
                  label="Jornada semanal"
                  value={formatDuration(data.standard_weekly_work_minutes)}
                />
                <SettingRow
                  label="Descanso entre jornadas"
                  value={formatDuration(data.min_rest_between_shifts_minutes)}
                  hint="Art. 66"
                />
                <SettingRow
                  label="Intervalo mínimo"
                  value={`${formatDuration(data.min_break_minutes)} acima de ${formatDuration(data.break_required_after_minutes)}`}
                  hint="Art. 71"
                />
                <SettingRow
                  label="Período noturno"
                  value={`${formatTime(data.night_period_start)} às ${formatTime(data.night_period_end)}`}
                  hint="Art. 73"
                />
              </dl>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function SettingsSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-3 py-2">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-6 w-full" />
      ))}
    </div>
  )
}
