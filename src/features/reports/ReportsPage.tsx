import { useMemo, useState } from 'react'
import { AlertTriangle, BarChart3, Download, Printer } from 'lucide-react'

import { EmptyState } from '@/components/common/EmptyState'
import { DateInput } from '@/components/common/MaskedInputs'
import { PageHeader } from '@/components/common/PageHeader'
import { QueryErrorAlert } from '@/components/common/QueryErrorAlert'
import { StatCard } from '@/features/dashboard/components/StatCard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useApprovedAbsences } from '@/features/absences/queries'
import { useEmployees } from '@/features/employees/queries'
import { useDepartments } from '@/features/organization/queries'
import { HoursChart } from '@/features/reports/HoursChart'
import { useReportEntries } from '@/features/reports/queries'
import { WarningsPanel } from '@/features/schedules/WarningsPanel'
import { useBusinessSettings } from '@/features/settings/use-business-settings'
import { cn } from '@/lib/utils'
import type { ReportSource } from '@/services/reports.service'
import {
  brDateToIso,
  formatDate,
  formatDuration,
  formatTime,
  todayInAppZone,
} from '@/utils/datetime'
import { downloadCsv, toCsv } from '@/utils/csv'
import { ABSENCE_COLUMNS, buildReport, MAX_REPORT_DAYS, type ReportRow } from '@/utils/report'
import { ENTRY_TYPE_META } from '@/utils/schedule'
import { addDaysIso, datesBetween, diffDaysIso, monthBounds, weekStartFor } from '@/utils/week'

const ABSENCE_HEADERS: Record<(typeof ABSENCE_COLUMNS)[number], string> = {
  day_off: 'Folgas',
  bonus_day_off: 'Day Off',
  vacation: 'Férias',
  medical_leave: 'Atestados',
  absence: 'Faltas',
  time_bank: 'Banco h.',
}

function signedDuration(minutes: number): string {
  if (minutes === 0) return '0h'
  return `${minutes > 0 ? '+' : '−'}${formatDuration(Math.abs(minutes))}`
}

function hours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100
}

export default function ReportsPage() {
  const today = todayInAppZone()
  const settings = useBusinessSettings()
  const initial = monthBounds(today)
  const [fromText, setFromText] = useState(formatDate(initial.from))
  const [toText, setToText] = useState(formatDate(initial.to))
  const [source, setSource] = useState<ReportSource>('published')
  const [department, setDepartment] = useState('all')

  const from = brDateToIso(fromText)
  const to = brDateToIso(toText)
  const rangeError =
    !from || !to
      ? 'Informe as datas no formato DD/MM/AAAA.'
      : to < from
        ? 'A data final deve ser igual ou posterior à inicial.'
        : diffDaysIso(from, to) + 1 > MAX_REPORT_DAYS
          ? `O período máximo é de ${MAX_REPORT_DAYS} dias.`
          : null
  const validFrom = rangeError ? null : from
  const validTo = rangeError ? null : to

  // Inclui o dia anterior para avaliar o descanso entre jornadas.
  const entries = useReportEntries(source, validFrom ? addDaysIso(validFrom, -1) : null, validTo)
  const absences = useApprovedAbsences(validFrom, validTo)
  const employees = useEmployees(true)
  const departments = useDepartments()

  function applyPreset(range: { from: string; to: string }) {
    setFromText(formatDate(range.from))
    setToText(formatDate(range.to))
  }

  const report = useMemo(() => {
    if (
      !validFrom ||
      !validTo ||
      !settings.data ||
      !entries.data ||
      !absences.data ||
      !employees.data
    )
      return null
    const filtered = employees.data.filter(
      (employee) =>
        department === 'all' ||
        (department === 'none' ? !employee.department_id : employee.department_id === department),
    )
    const ids = new Set(filtered.map((employee) => employee.id))
    const s = settings.data
    return buildReport({
      dates: datesBetween(validFrom, validTo),
      weekStartsOn: s.week_starts_on,
      employees: filtered.map((employee) => ({
        id: employee.id,
        name: employee.full_name,
        department: employee.department?.name ?? null,
        contractWeeklyMinutes: employee.contract_weekly_minutes,
        hireDate: employee.hire_date,
        terminationDate: employee.termination_date,
        archived: Boolean(employee.deleted_at),
      })),
      entries: entries.data
        .filter((entry) => ids.has(entry.employee_id))
        .map((entry) => ({
          id: entry.id,
          employeeId: entry.employee_id,
          workDate: entry.work_date,
          entryType: entry.entry_type,
          startTime: entry.start_time,
          endTime: entry.end_time,
          breakMinutes: entry.break_minutes,
        })),
      absences: absences.data
        .filter((absence) => absence.status === 'approved' && ids.has(absence.employee_id))
        .map((absence) => ({
          employeeId: absence.employee_id,
          absenceType: absence.absence_type,
          startDate: absence.start_date,
          endDate: absence.end_date,
        })),
      settings: {
        maxDailyMinutes: s.max_daily_work_minutes,
        minRestMinutes: s.min_rest_between_shifts_minutes,
        breakRequiredAfterMinutes: s.break_required_after_minutes,
        minBreakMinutes: s.min_break_minutes,
        standardDailyMinutes: s.standard_daily_work_minutes,
        nightStart: formatTime(s.night_period_start),
        nightEnd: formatTime(s.night_period_end),
      },
    })
  }, [validFrom, validTo, settings.data, entries.data, absences.data, employees.data, department])

  const employeeNames = useMemo(
    () => new Map((employees.data ?? []).map((employee) => [employee.id, employee.full_name])),
    [employees.data],
  )

  function exportCsv() {
    if (!report || !validFrom || !validTo) return
    const headers = [
      'Funcionário',
      'Setor',
      'Dias trabalhados',
      'Horas planejadas',
      'Horas do contrato',
      'Saldo (h)',
      'Horas noturnas',
      'Domingos trabalhados',
      'Dias acima da jornada padrão',
      ...ABSENCE_COLUMNS.map((type) => `${ENTRY_TYPE_META[type].label} (dias)`),
      'Alertas CLT',
    ]
    const line = (
      row: Pick<ReportRow, Exclude<keyof ReportRow, 'employeeId' | 'name' | 'department'>>,
      name: string,
      dept: string,
    ) => [
      name,
      dept,
      row.workDays,
      hours(row.netMinutes),
      hours(row.contractMinutes),
      hours(row.balanceMinutes),
      hours(row.nightMinutes),
      row.sundaysWorked,
      row.overtimeDays,
      ...ABSENCE_COLUMNS.map((type) => row.absenceDays[type]),
      row.warnings,
    ]
    const csv = toCsv(headers, [
      ...report.rows.map((row) => line(row, row.name, row.department ?? '')),
      line(report.totals, 'TOTAL', ''),
    ])
    downloadCsv(
      `relatorio-escalas_${validFrom}_a_${validTo}_${source === 'published' ? 'publicada' : 'rascunho'}.csv`,
      csv,
    )
  }

  const loading =
    Boolean(validFrom) &&
    (settings.isPending || entries.isPending || absences.isPending || employees.isPending)
  const error = settings.error ?? entries.error ?? absences.error ?? employees.error
  const weekStart = weekStartFor(today, settings.data?.week_starts_on ?? 1)

  return (
    <div className="space-y-5">
      <PageHeader
        title="Relatórios"
        description={
          validFrom && validTo
            ? `Jornadas de ${formatDate(validFrom)} a ${formatDate(validTo)} · escala ${source === 'published' ? 'publicada' : 'em rascunho'}`
            : 'Jornadas, contrato e conformidade por período.'
        }
        actions={
          <div className="flex gap-2 print:hidden">
            <Button variant="outline" onClick={() => window.print()} disabled={!report}>
              <Printer aria-hidden />
              Imprimir / PDF
            </Button>
            <Button onClick={exportCsv} disabled={!report || report.rows.length === 0}>
              <Download aria-hidden />
              Exportar CSV
            </Button>
          </div>
        }
      />

      <Card className="gap-4 py-4 print:hidden">
        <CardContent className="space-y-3 px-4 sm:px-6">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Períodos rápidos">
            <Button variant="outline" size="sm" onClick={() => applyPreset(monthBounds(today))}>
              Este mês
            </Button>
            <Button variant="outline" size="sm" onClick={() => applyPreset(monthBounds(today, -1))}>
              Mês anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                applyPreset({ from: addDaysIso(weekStart, -28), to: addDaysIso(weekStart, -1) })
              }
            >
              Últimas 4 semanas
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="report-from">Início</Label>
              <DateInput
                id="report-from"
                value={fromText}
                onChange={setFromText}
                aria-invalid={Boolean(rangeError && !from)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="report-to">Término</Label>
              <DateInput
                id="report-to"
                value={toText}
                onChange={setToText}
                aria-invalid={Boolean(rangeError && from)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="report-source">Escala</Label>
              <Select value={source} onValueChange={(value) => setSource(value as ReportSource)}>
                <SelectTrigger id="report-source">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="published">Publicada (oficial)</SelectItem>
                  <SelectItem value="draft">Rascunho (em edição)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="report-department">Setor</Label>
              <Select value={department} onValueChange={setDepartment}>
                <SelectTrigger id="report-department">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os setores</SelectItem>
                  <SelectItem value="none">Sem setor</SelectItem>
                  {departments.data?.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {rangeError && (
            <p role="alert" className="text-sm text-destructive">
              {rangeError}
            </p>
          )}
        </CardContent>
      </Card>

      {error ? (
        <QueryErrorAlert error={error} />
      ) : rangeError ? null : loading || !report ? (
        <div className="space-y-3" role="status" aria-label="Gerando relatório">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-28" />
            ))}
          </div>
          <Skeleton className="h-64" />
        </div>
      ) : report.rows.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={BarChart3}
              title="Nenhum funcionário no período"
              description="Ajuste o período ou o setor."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <section
            aria-label="Totais do período"
            className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
          >
            <StatCard
              label="Horas planejadas"
              value={formatDuration(report.totals.netMinutes)}
              hint={`${report.totals.workDays} dia(s) de trabalho`}
              icon={BarChart3}
              tone="success"
            />
            <StatCard
              label="Contrato no período"
              value={formatDuration(report.totals.contractMinutes)}
              hint={`Saldo ${signedDuration(report.totals.balanceMinutes)}`}
              icon={BarChart3}
              tone="special"
            />
            <StatCard
              label="Horas noturnas"
              value={formatDuration(report.totals.nightMinutes)}
              hint={`${report.totals.sundaysWorked} domingo(s) trabalhado(s)`}
              icon={BarChart3}
              tone="neutral"
            />
            <StatCard
              label="Alertas da CLT"
              value={String(report.totals.warnings)}
              hint={`${report.fullWeeks} semana(s) completa(s) avaliada(s)`}
              icon={AlertTriangle}
              tone={report.totals.warnings > 0 ? 'dayOff' : 'neutral'}
            />
          </section>

          <WarningsPanel warnings={report.warnings} employeeNames={employeeNames} />

          <Card className="break-inside-avoid gap-4">
            <CardHeader>
              <CardTitle>Horas planejadas × contrato</CardTitle>
              <CardDescription>
                Contrato proporcional aos dias do período (e às datas de admissão/desligamento).
              </CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <HoursChart rows={report.rows} />
            </CardContent>
          </Card>

          <Card className="gap-4">
            <CardHeader>
              <CardTitle>Detalhamento por funcionário</CardTitle>
              <CardDescription>
                Saldo positivo indica horas acima do contrato. Ausências contam dias; a ausência
                aprovada prevalece sobre a escala.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0 sm:px-6">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] border-collapse text-sm">
                  <caption className="sr-only">Relatório de jornadas por funcionário</caption>
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th scope="col" className="sticky left-0 bg-card px-3 py-2 font-medium">
                        Funcionário
                      </th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">
                        Dias
                      </th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">
                        Planejadas
                      </th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">
                        Contrato
                      </th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">
                        Saldo
                      </th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">
                        Noturnas
                      </th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">
                        Domingos
                      </th>
                      <th
                        scope="col"
                        className="px-2 py-2 text-right font-medium"
                        title="Dias acima da jornada diária padrão"
                      >
                        &gt; Jornada
                      </th>
                      {ABSENCE_COLUMNS.map((type) => (
                        <th key={type} scope="col" className="px-2 py-2 text-right font-medium">
                          {ABSENCE_HEADERS[type]}
                        </th>
                      ))}
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Alertas
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((row) => (
                      <tr
                        key={row.employeeId}
                        className="border-b last:border-b-0 hover:bg-muted/20"
                      >
                        <th
                          scope="row"
                          className="sticky left-0 bg-card px-3 py-2 text-left font-normal"
                        >
                          <p className="font-medium">{row.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {row.department ?? 'Sem setor'}
                          </p>
                        </th>
                        <td className="px-2 py-2 text-right tabular-nums">{row.workDays}</td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {formatDuration(row.netMinutes)}
                        </td>
                        <td className="px-2 py-2 text-right text-muted-foreground tabular-nums">
                          {formatDuration(row.contractMinutes)}
                        </td>
                        <td
                          className={cn(
                            'px-2 py-2 text-right tabular-nums',
                            row.balanceMinutes > 0 ? 'text-warning' : 'text-muted-foreground',
                          )}
                        >
                          {signedDuration(row.balanceMinutes)}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {row.nightMinutes ? formatDuration(row.nightMinutes) : '—'}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {row.sundaysWorked || '—'}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {row.overtimeDays || '—'}
                        </td>
                        {ABSENCE_COLUMNS.map((type) => (
                          <td key={type} className="px-2 py-2 text-right tabular-nums">
                            {row.absenceDays[type] || '—'}
                          </td>
                        ))}
                        <td
                          className={cn(
                            'px-3 py-2 text-right tabular-nums',
                            row.warnings > 0 && 'font-semibold text-warning',
                          )}
                        >
                          {row.warnings || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t bg-muted/30 font-semibold">
                      <th scope="row" className="sticky left-0 bg-muted px-3 py-2 text-left">
                        Total
                      </th>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {report.totals.workDays}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {formatDuration(report.totals.netMinutes)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {formatDuration(report.totals.contractMinutes)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {signedDuration(report.totals.balanceMinutes)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {formatDuration(report.totals.nightMinutes)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {report.totals.sundaysWorked}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {report.totals.overtimeDays}
                      </td>
                      {ABSENCE_COLUMNS.map((type) => (
                        <td key={type} className="px-2 py-2 text-right tabular-nums">
                          {report.totals.absenceDays[type]}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-right tabular-nums">
                        {report.totals.warnings}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </CardContent>
          </Card>

          <p className="text-xs text-muted-foreground">
            Gerado em {formatDate(today)}. Feriados, escala 12×36 e regras de convenção coletiva não
            são considerados.
          </p>
        </>
      )}
    </div>
  )
}
