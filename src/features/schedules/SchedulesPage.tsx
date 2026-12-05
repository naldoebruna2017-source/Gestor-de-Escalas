import { useMemo, useState } from 'react'
import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  History,
  Loader2,
  Send,
  Users,
  UsersRound,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'

import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { QueryErrorAlert } from '@/components/common/QueryErrorAlert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EntryTypeLegend } from '@/features/dashboard/components/EntryTypeBadge'
import { useApprovedAbsences } from '@/features/absences/queries'
import { useEmployees } from '@/features/employees/queries'
import { ImportScheduleDialog } from '@/features/schedule-import/ImportScheduleDialog'
import { useBusinessSettings } from '@/features/settings/use-business-settings'
import { BulkEntryDialog } from '@/features/schedules/BulkEntryDialog'
import { CopyWeekDialog } from '@/features/schedules/CopyWeekDialog'
import { EmployeeWeekSheet } from '@/features/schedules/EmployeeWeekSheet'
import { EntryEditorDialog, type EditorTarget } from '@/features/schedules/EntryEditorDialog'
import { HistorySheet } from '@/features/schedules/HistorySheet'
import { PeriodStatusBadge } from '@/features/schedules/PeriodStatusBadge'
import { PublishDialog } from '@/features/schedules/PublishDialog'
import {
  useCreatePeriod,
  useEntriesInRange,
  usePeriodContaining,
} from '@/features/schedules/queries'
import { ScheduleDayView } from '@/features/schedules/ScheduleDayView'
import { ScheduleGrid, type CellTarget } from '@/features/schedules/ScheduleGrid'
import {
  buildScheduleRows,
  indexWarnings,
  toRuleEntries,
} from '@/features/schedules/schedule-view-model'
import { WarningsPanel } from '@/features/schedules/WarningsPanel'
import { useShiftTemplates } from '@/features/shifts/queries'
import { formatDateTime, parseIsoDate, todayInAppZone } from '@/utils/datetime'
import {
  evaluateAbsenceConflicts,
  evaluateSchedule,
  summarizeWeek,
  type RuleAbsence,
} from '@/utils/schedule-rules'
import { addDaysIso, datesBetween, formatWeekRange, weekStartFor } from '@/utils/week'

export default function SchedulesPage() {
  const settings = useBusinessSettings()
  const [params, setParams] = useSearchParams()
  const today = todayInAppZone()
  const weekStartsOn = settings.data?.week_starts_on ?? 1

  const requested = params.get('semana')
  const anchor = requested && parseIsoDate(requested) ? requested : today
  const weekStart = settings.data ? weekStartFor(anchor, weekStartsOn) : null

  const period = usePeriodContaining(weekStart)
  const rangeStart = period.data?.start_date ?? weekStart
  const rangeEnd = period.data?.end_date ?? (weekStart ? addDaysIso(weekStart, 6) : null)
  const dates = useMemo(
    () => (rangeStart && rangeEnd ? datesBetween(rangeStart, rangeEnd) : []),
    [rangeStart, rangeEnd],
  )

  // Inclui o dia anterior ao período para avaliar o descanso entre jornadas.
  const entries = useEntriesInRange(rangeStart ? addDaysIso(rangeStart, -1) : null, rangeEnd)
  const previousPeriod = usePeriodContaining(rangeStart ? addDaysIso(rangeStart, -1) : null)
  const employees = useEmployees(true)
  const templates = useShiftTemplates(true)
  const approvedAbsences = useApprovedAbsences(rangeStart, rangeEnd)
  const createPeriod = useCreatePeriod()

  const [editor, setEditor] = useState<EditorTarget | null>(null)
  const [copyOpen, setCopyOpen] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [viewEmployeeId, setViewEmployeeId] = useState<string | null>(null)
  const [mobileDate, setMobileDate] = useState<string | null>(null)

  const currentPeriod = period.data ?? null
  const periodEntries = useMemo(
    () =>
      currentPeriod
        ? (entries.data ?? []).filter((entry) => entry.period_id === currentPeriod.id)
        : [],
    [entries.data, currentPeriod],
  )

  const rows = useMemo(
    () => (rangeStart ? buildScheduleRows(employees.data ?? [], periodEntries, rangeStart) : []),
    [employees.data, periodEntries, rangeStart],
  )

  const nightPeriod = settings.data
    ? { start: settings.data.night_period_start, end: settings.data.night_period_end }
    : undefined

  const ruleAbsences = useMemo<RuleAbsence[]>(
    () =>
      (approvedAbsences.data ?? [])
        // O serviço já filtra no servidor; a checagem aqui é defesa em profundidade.
        .filter((absence) => absence.status === 'approved')
        .map((absence) => ({
          employeeId: absence.employee_id,
          absenceType: absence.absence_type,
          startDate: absence.start_date,
          endDate: absence.end_date,
        })),
    [approvedAbsences.data],
  )

  // Ausência aprovada por "funcionário|data" (marcadores na grade).
  const absenceByCell = useMemo(() => {
    const map = new Map<string, RuleAbsence['absenceType']>()
    for (const absence of ruleAbsences) {
      for (const date of dates) {
        if (absence.startDate <= date && absence.endDate >= date) {
          map.set(`${absence.employeeId}|${date}`, absence.absenceType)
        }
      }
    }
    return map
  }, [ruleAbsences, dates])

  const warnings = useMemo(() => {
    if (!settings.data || !currentPeriod) return []
    const ruleEntries = toRuleEntries(entries.data ?? [])
    const absenceWarnings = evaluateAbsenceConflicts(ruleEntries, ruleAbsences, dates)
    return [
      ...absenceWarnings,
      ...evaluateSchedule(
        ruleEntries,
        rows.map((row) => ({
          id: row.employee.id,
          contractWeeklyMinutes: row.employee.contract_weekly_minutes,
        })),
        dates,
        {
          maxDailyMinutes: settings.data.max_daily_work_minutes,
          minRestMinutes: settings.data.min_rest_between_shifts_minutes,
          breakRequiredAfterMinutes: settings.data.break_required_after_minutes,
          minBreakMinutes: settings.data.min_break_minutes,
        },
      ),
    ].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  }, [settings.data, currentPeriod, entries.data, rows, dates, ruleAbsences])

  const { byCell, byEmployee } = useMemo(() => indexWarnings(warnings), [warnings])
  const summaries = useMemo(
    () =>
      summarizeWeek(
        toRuleEntries(periodEntries),
        dates,
        settings.data
          ? { start: settings.data.night_period_start, end: settings.data.night_period_end }
          : undefined,
      ),
    [periodEntries, dates, settings.data],
  )
  const templateCodes = useMemo(
    () => new Map((templates.data ?? []).map((template) => [template.id, template.code])),
    [templates.data],
  )
  const templateNames = useMemo(
    () => new Map((templates.data ?? []).map((template) => [template.id, template.name])),
    [templates.data],
  )
  const viewedRow = rows.find((row) => row.employee.id === viewEmployeeId) ?? null
  const employeeNames = useMemo(
    () => new Map((employees.data ?? []).map((employee) => [employee.id, employee.full_name])),
    [employees.data],
  )

  const scheduledEmployees = new Set(periodEntries.map((entry) => entry.employee_id))
  const linkedEmployeeCount = (employees.data ?? []).filter(
    (employee) =>
      scheduledEmployees.has(employee.id) && employee.profile?.is_active && !employee.deleted_at,
  ).length

  function goToWeek(offsetDays: number) {
    if (!rangeStart) return
    setParams({ semana: addDaysIso(rangeStart, offsetDays) }, { replace: true })
    setMobileDate(null)
  }

  function openEditor(target: CellTarget) {
    const employee = employees.data?.find((item) => item.id === target.employeeId)
    if (employee) setEditor({ employee, date: target.date, entry: target.entry })
  }

  async function handleCreate(copyAfter: boolean) {
    if (!weekStart) return
    await createPeriod.mutateAsync({ start: weekStart, end: addDaysIso(weekStart, 6) })
    if (copyAfter) setCopyOpen(true)
  }

  const loading = settings.isPending || (Boolean(weekStart) && period.isPending)
  const loadError = settings.error ?? period.error ?? entries.error ?? employees.error
  const readOnly = currentPeriod?.status === 'archived'
  const selectedMobileDate = mobileDate ?? (dates.includes(today) ? today : (dates[0] ?? today))
  const canPublish =
    currentPeriod !== null &&
    !readOnly &&
    periodEntries.length > 0 &&
    (currentPeriod.status === 'draft' || currentPeriod.has_unpublished_changes)

  return (
    <div className="space-y-5">
      <PageHeader
        title="Escalas"
        description={
          rangeStart && rangeEnd
            ? `Semana de ${formatWeekRange(rangeStart, rangeEnd)}`
            : 'Planejamento semanal'
        }
        actions={
          <div className="flex flex-wrap items-center gap-1">
            <Button variant="outline" onClick={() => setImportOpen(true)} className="mr-1">
              <FileSpreadsheet aria-hidden />
              Importar planilha
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => goToWeek(-7)}
              aria-label="Semana anterior"
              disabled={!rangeStart}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setParams({}, { replace: true })
                setMobileDate(null)
              }}
              disabled={Boolean(rangeStart && dates.includes(today))}
            >
              Hoje
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => goToWeek(7)}
              aria-label="Próxima semana"
              disabled={!rangeStart}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        }
      />

      {loadError ? (
        <QueryErrorAlert
          error={loadError}
          onRetry={() =>
            void Promise.all([period.refetch(), entries.refetch(), employees.refetch()])
          }
        />
      ) : loading ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      ) : !currentPeriod ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={CalendarDays}
              title="Nenhuma escala para esta semana"
              description="Crie a escala em branco ou parta da semana anterior e ajuste apenas as diferenças."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => handleCreate(false)}
                    disabled={createPeriod.isPending}
                  >
                    {createPeriod.isPending ? (
                      <Loader2 className="animate-spin" aria-hidden />
                    ) : (
                      <CalendarPlus aria-hidden />
                    )}
                    Criar em branco
                  </Button>
                  {previousPeriod.data && (
                    <Button onClick={() => handleCreate(true)} disabled={createPeriod.isPending}>
                      <Copy aria-hidden />
                      Criar copiando a semana anterior
                    </Button>
                  )}
                </div>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <PeriodStatusBadge period={currentPeriod} />
              {currentPeriod.published_at && (
                <p className="text-xs text-muted-foreground">
                  Última publicação em {formatDateTime(currentPeriod.published_at)}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {!readOnly && rows.length > 0 && (
                <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)}>
                  <UsersRound aria-hidden />
                  Lançar em massa
                </Button>
              )}
              {!readOnly && (
                <Button variant="outline" size="sm" onClick={() => setCopyOpen(true)}>
                  <Copy aria-hidden />
                  Copiar semana anterior
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setHistoryOpen(true)}>
                <History aria-hidden />
                Histórico
              </Button>
              {!readOnly && (
                <Button size="sm" onClick={() => setPublishOpen(true)} disabled={!canPublish}>
                  <Send aria-hidden />
                  {currentPeriod.status === 'draft' ? 'Publicar' : 'Publicar alterações'}
                </Button>
              )}
            </div>
          </div>

          <WarningsPanel warnings={warnings} employeeNames={employeeNames} />

          {rows.length === 0 ? (
            <Card>
              <CardContent>
                <EmptyState
                  icon={Users}
                  title="Nenhum funcionário ativo"
                  description="Cadastre a equipe para montar a escala."
                  action={
                    <Button asChild size="sm">
                      <Link to="/funcionarios">Ir para Funcionários</Link>
                    </Button>
                  }
                />
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="hidden md:block">
                <ScheduleGrid
                  rows={rows}
                  dates={dates}
                  today={today}
                  readOnly={readOnly}
                  templateCodes={templateCodes}
                  summaries={summaries}
                  warningsByCell={byCell}
                  absenceByCell={absenceByCell}
                  warningsByEmployee={byEmployee}
                  onSelect={openEditor}
                  onOpenEmployee={setViewEmployeeId}
                />
              </div>
              <div className="md:hidden">
                <ScheduleDayView
                  rows={rows}
                  dates={dates}
                  today={today}
                  selectedDate={selectedMobileDate}
                  onSelectDate={setMobileDate}
                  readOnly={readOnly}
                  templateCodes={templateCodes}
                  warningsByCell={byCell}
                  absenceByCell={absenceByCell}
                  onSelect={openEditor}
                  onOpenEmployee={setViewEmployeeId}
                />
              </div>
            </>
          )}

          <EntryTypeLegend />

          <EntryEditorDialog
            target={editor}
            period={currentPeriod}
            dates={dates}
            templates={templates.data ?? []}
            nightPeriod={nightPeriod}
            employees={rows.map((row) => row.employee)}
            onClose={() => setEditor(null)}
          />
          <EmployeeWeekSheet
            row={viewedRow}
            period={currentPeriod}
            dates={dates}
            today={today}
            summary={viewedRow ? summaries.get(viewedRow.employee.id) : undefined}
            warnings={viewedRow ? (byEmployee.get(viewedRow.employee.id) ?? []) : []}
            absenceByCell={absenceByCell}
            templateNames={templateNames}
            onClose={() => setViewEmployeeId(null)}
          />
          <BulkEntryDialog
            open={bulkOpen}
            onOpenChange={setBulkOpen}
            employees={rows.map((row) => row.employee)}
            dates={dates}
            templates={templates.data ?? []}
            nightPeriod={nightPeriod}
          />
          <CopyWeekDialog
            open={copyOpen}
            onOpenChange={setCopyOpen}
            source={previousPeriod.data ?? null}
            target={currentPeriod}
            targetEntryCount={periodEntries.length}
          />
          <PublishDialog
            open={publishOpen}
            onOpenChange={setPublishOpen}
            period={currentPeriod}
            entryCount={periodEntries.length}
            employeeCount={scheduledEmployees.size}
            linkedEmployeeCount={linkedEmployeeCount}
            warnings={warnings}
            employeeNames={employeeNames}
          />
          <HistorySheet period={currentPeriod} open={historyOpen} onOpenChange={setHistoryOpen} />
        </>
      )}

      <ImportScheduleDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onGoToDate={(date) => {
          setParams({ semana: date }, { replace: true })
          setMobileDate(null)
        }}
      />
    </div>
  )
}
