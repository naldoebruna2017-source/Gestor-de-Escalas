import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowLeft, Loader2, Upload } from 'lucide-react'

import { FormRootError } from '@/components/common/FormRootError'
import { QueryErrorAlert } from '@/components/common/QueryErrorAlert'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useEmployees } from '@/features/employees/queries'
import type { ParsedEntry, ShiftTemplateRef } from '@/features/schedule-import/cells'
import type { LoadedWorkbook } from '@/features/schedule-import/ImportSourceStep'
import { parseSheetRows } from '@/features/schedule-import/layouts'
import {
  collectPeople,
  IGNORE,
  initialMapping,
  type MappingValue,
  type MatchEmployee,
  type SheetPerson,
} from '@/features/schedule-import/matching'
import {
  buildPreview,
  type PreviewRow,
  type PreviewStatus,
} from '@/features/schedule-import/preview'
import { useExistingDraft, useImportSchedule } from '@/features/schedule-import/queries'
import { useBusinessSettings } from '@/features/settings/use-business-settings'
import { useShiftTemplates } from '@/features/shifts/queries'
import { toUserMessage } from '@/lib/errors'
import type { ImportMode, ImportResult } from '@/services/schedule-import.service'
import { formatDate, formatShiftRange } from '@/utils/datetime'
import { ENTRY_TYPE_META } from '@/utils/schedule'
import { compareText } from '@/utils/text'
import { formatWeekRange } from '@/utils/week'

const VISIBLE_ROWS = 200

const STATUS_META: Record<
  PreviewStatus,
  { label: string; variant: 'success' | 'warning' | 'destructive' | 'outline' }
> = {
  ok: { label: 'OK', variant: 'success' },
  warning: { label: 'Aviso', variant: 'warning' },
  error: { label: 'Erro', variant: 'destructive' },
  skipped: { label: 'Ignorada', variant: 'outline' },
}

const LAYOUT_LABEL = {
  list: 'Lista (modelo do sistema)',
  grid: 'Grade (funcionários × datas)',
} as const

function describeEntry(entry: ParsedEntry): string {
  if (entry.kind !== 'work') return ENTRY_TYPE_META[entry.kind].label
  const breakText = entry.breakMinutes ? ` · int. ${entry.breakMinutes} min` : ''
  return `${formatShiftRange(entry.startTime, entry.endTime)}${breakText}${entry.isSpecial ? ' · especial' : ''}`
}

type ImportReviewStepProps = {
  workbook: LoadedWorkbook
  onBack: () => void
  onCancel: () => void
  onImported: (result: ImportResult, range: { from: string; to: string } | null) => void
}

export function ImportReviewStep({
  workbook,
  onBack,
  onCancel,
  onImported,
}: ImportReviewStepProps) {
  const employees = useEmployees(false)
  const templates = useShiftTemplates(false)
  const settings = useBusinessSettings()
  const importSchedule = useImportSchedule()

  const [sheetIndex, setSheetIndex] = useState(0)
  const [manual, setManual] = useState<Record<string, MappingValue>>({})
  const [mode, setMode] = useState<ImportMode>('replace')
  const [skipErrors, setSkipErrors] = useState(false)
  const [filter, setFilter] = useState<'problems' | 'all'>('problems')
  const [error, setError] = useState<string>()

  const templateRefs = useMemo<ShiftTemplateRef[]>(
    () =>
      (templates.data ?? [])
        .filter((template) => template.is_active && !template.deleted_at)
        .map((template) => ({
          id: template.id,
          name: template.name,
          code: template.code,
          startTime: template.start_time,
          endTime: template.end_time,
          breakMinutes: template.break_minutes,
          isSpecial: template.is_special,
        })),
    [templates.data],
  )

  const matchEmployees = useMemo<MatchEmployee[]>(
    () =>
      (employees.data ?? [])
        .filter((employee) => !employee.deleted_at)
        .map((employee) => ({
          id: employee.id,
          fullName: employee.full_name,
          displayName: employee.display_name,
          registrationCode: employee.registration_code,
          status: employee.status,
          terminationDate: employee.termination_date,
          contractWeeklyMinutes: employee.contract_weekly_minutes,
        }))
        .sort((a, b) => compareText(a.fullName, b.fullName)),
    [employees.data],
  )

  const sheet = workbook.sheets[sheetIndex] ?? workbook.sheets[0]
  const parsed = useMemo(
    () =>
      sheet && templates.data
        ? parseSheetRows(sheet.rows, {
            templates: templateRefs,
            referenceYear: workbook.referenceYear,
          })
        : null,
    [sheet, templates.data, templateRefs, workbook.referenceYear],
  )
  const rawRows = parsed?.ok ? parsed.rows : null

  const people = useMemo(
    () => (rawRows ? collectPeople(rawRows, matchEmployees) : []),
    [rawRows, matchEmployees],
  )
  const mapping = useMemo(() => ({ ...initialMapping(people), ...manual }), [people, manual])

  const range = useMemo(() => {
    const dates = (rawRows ?? []).map((row) => row.date).filter((date): date is string => !!date)
    if (dates.length === 0) return null
    const sorted = [...dates].sort()
    return { from: sorted[0] as string, to: sorted[sorted.length - 1] as string }
  }, [rawRows])
  const existing = useExistingDraft(range)

  const ruleSettings = useMemo(
    () =>
      settings.data
        ? {
            maxDailyMinutes: settings.data.max_daily_work_minutes,
            minRestMinutes: settings.data.min_rest_between_shifts_minutes,
            breakRequiredAfterMinutes: settings.data.break_required_after_minutes,
            minBreakMinutes: settings.data.min_break_minutes,
          }
        : null,
    [settings.data],
  )

  const preview = useMemo(
    () =>
      rawRows && existing.data
        ? buildPreview({
            rows: rawRows,
            mapping,
            employees: matchEmployees,
            existing: existing.data,
            mode,
            settings: ruleSettings,
          })
        : null,
    [rawRows, existing.data, mapping, matchEmployees, mode, ruleSettings],
  )

  const loadError = employees.error ?? templates.error ?? settings.error ?? existing.error
  const loading =
    employees.isPending ||
    templates.isPending ||
    settings.isPending ||
    (range && existing.isPending)

  const errorCount = preview?.summary.error ?? 0
  const canImport =
    preview !== null &&
    preview.payload.length > 0 &&
    !preview.blocking &&
    (errorCount === 0 || skipErrors) &&
    !importSchedule.isPending

  const visibleRows = (preview?.rows ?? []).filter(
    (row) => filter === 'all' || row.status === 'error' || row.status === 'warning',
  )

  async function handleImport() {
    if (!preview) return
    setError(undefined)
    try {
      const result = await importSchedule.mutateAsync({ rows: preview.payload, mode })
      onImported(result, preview.range)
    } catch (cause) {
      setError(toUserMessage(cause))
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {workbook.sheets.length > 1 && (
          <div className="space-y-1.5">
            <Label htmlFor="import-sheet">Aba</Label>
            <Select
              value={String(sheetIndex)}
              onValueChange={(value) => {
                setSheetIndex(Number(value))
                setSkipErrors(false)
              }}
            >
              <SelectTrigger id="import-sheet">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {workbook.sheets.map((item, index) => (
                  <SelectItem key={`${item.name}-${index}`} value={String(index)}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="import-mode">Dias que já têm lançamentos</Label>
          <Select value={mode} onValueChange={(value) => setMode(value as ImportMode)}>
            <SelectTrigger id="import-mode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="replace">Substituir pelo que está na planilha</SelectItem>
              <SelectItem value="fill">Manter e importar só os dias vazios</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {loadError ? (
        <QueryErrorAlert error={loadError} />
      ) : loading || !parsed ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : !parsed.ok ? (
        <Alert variant="warning">
          <AlertTriangle aria-hidden />
          <AlertDescription>{parsed.error}</AlertDescription>
        </Alert>
      ) : (
        preview && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="outline">{LAYOUT_LABEL[parsed.layout]}</Badge>
              {preview.range && (
                <span className="text-muted-foreground tabular-nums">
                  {formatWeekRange(preview.range.from, preview.range.to)}
                </span>
              )}
              <span className="ml-auto flex flex-wrap gap-1.5">
                {(Object.keys(STATUS_META) as PreviewStatus[]).map((status) =>
                  preview.summary[status] > 0 ? (
                    <Badge key={status} variant={STATUS_META[status].variant}>
                      {preview.summary[status]} {STATUS_META[status].label.toLowerCase()}
                    </Badge>
                  ) : null,
                )}
              </span>
            </div>

            <PeopleMapping
              people={people}
              mapping={mapping}
              employees={matchEmployees}
              onChange={(key, value) => setManual((current) => ({ ...current, [key]: value }))}
            />

            <section className="space-y-2" aria-label="Pré-visualização">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium">Pré-visualização</h3>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant={filter === 'problems' ? 'secondary' : 'ghost'}
                    onClick={() => setFilter('problems')}
                  >
                    Erros e avisos
                  </Button>
                  <Button
                    size="sm"
                    variant={filter === 'all' ? 'secondary' : 'ghost'}
                    onClick={() => setFilter('all')}
                  >
                    Todas ({preview.rows.length})
                  </Button>
                </div>
              </div>
              <PreviewTable rows={visibleRows} />
            </section>

            {preview.blocking && (
              <Alert variant="destructive">
                <AlertTriangle aria-hidden />
                <AlertDescription>{preview.blocking}</AlertDescription>
              </Alert>
            )}

            {errorCount > 0 && (
              <div className="flex items-start justify-between gap-3 rounded-lg border border-warning/40 bg-warning-muted p-3">
                <Label htmlFor="skip-errors" className="block space-y-1 font-normal">
                  <span className="block font-medium">
                    Importar sem as {errorCount} linha(s) com erro
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Ou corrija a planilha (ou associe os funcionários acima) e carregue de novo.
                  </span>
                </Label>
                <Switch id="skip-errors" checked={skipErrors} onCheckedChange={setSkipErrors} />
              </div>
            )}

            {mode === 'replace' && preview.rows.some((row) => row.replaces > 0) && (
              <p className="text-xs text-muted-foreground">
                {preview.rows.reduce((total, row) => total + row.replaces, 0)} lançamento(s) já
                existentes nos mesmos dias serão substituídos.
              </p>
            )}
          </>
        )
      )}

      <FormRootError message={error} />

      <DialogFooter className="gap-2 sm:justify-between">
        <Button variant="ghost" onClick={onBack} disabled={importSchedule.isPending}>
          <ArrowLeft aria-hidden />
          Trocar planilha
        </Button>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="outline" onClick={onCancel} disabled={importSchedule.isPending}>
            Cancelar
          </Button>
          <Button onClick={handleImport} disabled={!canImport}>
            {importSchedule.isPending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <Upload aria-hidden />
            )}
            Importar {preview?.payload.length ?? 0} lançamento(s)
          </Button>
        </div>
      </DialogFooter>
    </div>
  )
}

function PeopleMapping({
  people,
  mapping,
  employees,
  onChange,
}: {
  people: SheetPerson[]
  mapping: Record<string, MappingValue | undefined>
  employees: MatchEmployee[]
  onChange: (key: string, value: MappingValue) => void
}) {
  if (people.length === 0) return null
  const pending = people.filter((person) => !mapping[person.key]).length
  const ordered = [...people].sort(
    (a, b) => Number(Boolean(mapping[a.key])) - Number(Boolean(mapping[b.key])),
  )

  return (
    <section className="space-y-2" aria-label="Funcionários da planilha">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium">Funcionários da planilha ({people.length})</h3>
        {pending > 0 && (
          <span className="text-xs text-warning">
            {pending} sem associação — escolha o funcionário ou “Ignorar”
          </span>
        )}
      </div>
      <ul className="max-h-56 divide-y overflow-y-auto rounded-md border">
        {ordered.map((person) => {
          const value = mapping[person.key]
          return (
            <li
              key={person.key}
              className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="min-w-0 text-sm">
                <span className="font-medium break-words">{person.name}</span>
                {person.code && (
                  <span className="text-muted-foreground"> · matrícula {person.code}</span>
                )}
                <span className="block text-xs text-muted-foreground">
                  {person.rowCount} célula(s)
                  {person.suggestedId && value === person.suggestedId
                    ? ' · associado automaticamente'
                    : ''}
                </span>
              </span>
              <Select value={value ?? ''} onValueChange={(next) => onChange(person.key, next)}>
                <SelectTrigger
                  size="sm"
                  className="sm:w-64"
                  aria-label={`Funcionário para ${person.name}`}
                  aria-invalid={!value}
                >
                  <SelectValue placeholder="Escolher funcionário…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={IGNORE}>Ignorar (não importar)</SelectItem>
                  <SelectSeparator />
                  {employees.map((employee) => (
                    <SelectItem key={employee.id} value={employee.id}>
                      {employee.fullName}
                      {employee.status === 'terminated' ? ' (desligado)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function PreviewTable({ rows }: { rows: PreviewRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-md border px-3 py-6 text-center text-sm text-muted-foreground">
        Nenhum erro ou aviso. Use “Todas” para ver cada lançamento.
      </p>
    )
  }
  const shown = rows.slice(0, VISIBLE_ROWS)
  return (
    <div className="max-h-80 overflow-auto rounded-md border">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
          <tr className="border-b">
            <th className="px-3 py-2 font-medium">Planilha</th>
            <th className="px-3 py-2 font-medium">Funcionário</th>
            <th className="px-3 py-2 font-medium">Data</th>
            <th className="px-3 py-2 font-medium">Lançamento</th>
            <th className="px-3 py-2 font-medium">Situação</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {shown.map((row) => (
            <tr key={`${row.ref}-${row.order}`} className="align-top">
              <td className="px-3 py-2 text-xs whitespace-nowrap text-muted-foreground">
                {row.ref}
              </td>
              <td className="px-3 py-2">
                <span className="block">{row.employeeName ?? row.sheetName}</span>
                {row.employeeName && row.employeeName !== row.sheetName && (
                  <span className="block text-xs text-muted-foreground">{row.sheetName}</span>
                )}
              </td>
              <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                {row.date ? formatDate(row.date) : '—'}
              </td>
              <td className="px-3 py-2 tabular-nums">
                {row.entries.length > 0 ? row.entries.map(describeEntry).join(' + ') : '—'}
                {row.replaces > 0 && (
                  <span className="block text-xs text-muted-foreground">substitui o existente</span>
                )}
              </td>
              <td className="px-3 py-2">
                <Badge variant={STATUS_META[row.status].variant}>
                  {STATUS_META[row.status].label}
                </Badge>
                {row.messages.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                    {row.messages.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > VISIBLE_ROWS && (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
          Mostrando {VISIBLE_ROWS} de {rows.length} linhas.
        </p>
      )}
    </div>
  )
}
