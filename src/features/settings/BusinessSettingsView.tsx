import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { WEEKDAYS } from '@/features/settings/weekdays'
import type { BusinessSettings } from '@/types/domain'
import { formatDateTime, formatDuration, formatTime } from '@/utils/datetime'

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

/** Visualização somente leitura (gerentes). */
export function BusinessSettingsView({ settings }: { settings: BusinessSettings }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="gap-2">
        <CardHeader>
          <CardTitle>Estabelecimento</CardTitle>
          <CardDescription>Somente administradores podem alterar.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="divide-y">
            <SettingRow label="Nome" value={settings.business_name} />
            <SettingRow label="Fuso horário" value={settings.timezone} />
            <SettingRow label="Início da semana" value={WEEKDAYS[settings.week_starts_on] ?? '—'} />
            <SettingRow label="Última atualização" value={formatDateTime(settings.updated_at)} />
          </dl>
        </CardContent>
      </Card>
      <Card className="gap-2">
        <CardHeader>
          <CardTitle>Jornada de trabalho</CardTitle>
          <CardDescription>Limites usados nas validações da escala.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="divide-y">
            <SettingRow
              label="Jornada diária padrão"
              value={formatDuration(settings.standard_daily_work_minutes)}
            />
            <SettingRow
              label="Limite diário"
              value={formatDuration(settings.max_daily_work_minutes)}
              hint="Art. 59"
            />
            <SettingRow
              label="Jornada semanal"
              value={formatDuration(settings.standard_weekly_work_minutes)}
            />
            <SettingRow
              label="Descanso entre jornadas"
              value={formatDuration(settings.min_rest_between_shifts_minutes)}
              hint="Art. 66"
            />
            <SettingRow
              label="Intervalo mínimo"
              value={`${formatDuration(settings.min_break_minutes)} acima de ${formatDuration(settings.break_required_after_minutes)}`}
              hint="Art. 71"
            />
            <SettingRow
              label="Período noturno"
              value={`${formatTime(settings.night_period_start)} às ${formatTime(settings.night_period_end)}`}
              hint="Art. 73"
            />
          </dl>
        </CardContent>
      </Card>
    </div>
  )
}
