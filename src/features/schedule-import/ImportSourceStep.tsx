import { useState } from 'react'
import { Download, FileUp, Link2, Loader2 } from 'lucide-react'

import { FormRootError } from '@/components/common/FormRootError'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  ACCEPTED_FILE_TYPES,
  MAX_FILE_BYTES,
  readWorkbook,
  type SheetTable,
  templateCsv,
} from '@/features/schedule-import/workbook'
import { toUserMessage } from '@/lib/errors'
import { downloadSheetFromLink } from '@/services/schedule-import.service'
import { downloadCsv } from '@/utils/csv'
import { todayInAppZone } from '@/utils/datetime'

export type LoadedWorkbook = {
  sourceName: string
  sheets: SheetTable[]
  /** Ano usado em datas sem ano ("01/02"). */
  referenceYear: number
}

type ImportSourceStepProps = {
  onLoaded: (workbook: LoadedWorkbook) => void
  onCancel: () => void
}

export function ImportSourceStep({ onLoaded, onCancel }: ImportSourceStepProps) {
  const currentYear = Number(todayInAppZone().slice(0, 4))
  const [tab, setTab] = useState<'file' | 'link'>('file')
  const [url, setUrl] = useState('')
  const [year, setYear] = useState(currentYear)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()

  async function load(read: () => Promise<{ buffer: ArrayBuffer; name: string }>) {
    setError(undefined)
    setLoading(true)
    try {
      const { buffer, name } = await read()
      const sheets = await readWorkbook(buffer, name)
      if (sheets.length === 0) {
        setError('A planilha não tem abas com dados.')
        return
      }
      onLoaded({ sourceName: name, sheets, referenceYear: year })
    } catch (cause) {
      setError(toUserMessage(cause))
    } finally {
      setLoading(false)
    }
  }

  function handleFile(file: File | null) {
    if (!file) return
    if (file.size > MAX_FILE_BYTES) {
      setError('O arquivo excede o limite de 10 MB.')
      return
    }
    void load(async () => ({ buffer: await file.arrayBuffer(), name: file.name }))
  }

  function handleLink() {
    const link = url.trim()
    if (!link) {
      setError('Cole o link da planilha.')
      return
    }
    void load(async () => ({ buffer: await downloadSheetFromLink(link), name: 'Google Sheets' }))
  }

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={(value) => setTab(value as 'file' | 'link')}>
        <TabsList>
          <TabsTrigger value="file">
            <FileUp aria-hidden />
            Arquivo
          </TabsTrigger>
          <TabsTrigger value="link">
            <Link2 aria-hidden />
            Link do Google Sheets
          </TabsTrigger>
        </TabsList>

        <TabsContent value="file" className="space-y-2">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed px-3 py-8 text-center text-sm text-muted-foreground transition-colors focus-within:ring-2 focus-within:ring-ring hover:bg-accent/40">
            {loading ? (
              <Loader2 className="size-5 animate-spin" aria-hidden />
            ) : (
              <FileUp className="size-5" aria-hidden />
            )}
            <span>Selecionar planilha .xlsx ou .csv (até 10 MB)</span>
            <input
              type="file"
              accept={ACCEPTED_FILE_TYPES}
              className="sr-only"
              disabled={loading}
              aria-label="Arquivo da planilha"
              onChange={(event) => {
                handleFile(event.target.files?.[0] ?? null)
                event.target.value = ''
              }}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            No Excel, arquivos .xls antigos precisam ser salvos como .xlsx.
          </p>
        </TabsContent>

        <TabsContent value="link" className="space-y-2">
          <Label htmlFor="sheet-link">Link da planilha</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="sheet-link"
              type="url"
              inputMode="url"
              placeholder="https://docs.google.com/spreadsheets/d/…"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleLink()
              }}
              disabled={loading}
            />
            <Button onClick={handleLink} disabled={loading} className="shrink-0">
              {loading ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <Download aria-hidden />
              )}
              Carregar
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            No Google Sheets, use Compartilhar → “Qualquer pessoa com o link” (leitor). Todas as
            abas são carregadas; você escolhe a aba na próxima etapa.
          </p>
        </TabsContent>
      </Tabs>

      <div className="grid gap-3 rounded-lg border bg-background/40 p-3 text-sm sm:grid-cols-[1fr_auto] sm:items-start">
        <div className="space-y-1.5">
          <p className="font-medium">Formatos aceitos</p>
          <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
            <li>
              <strong className="text-foreground">Grade</strong>: funcionários nas linhas e datas no
              cabeçalho (pode ter várias semanas na mesma aba). Células como “18:00-02:00”, “18h às
              2h (1h)”, “10-14 / 18-22”, nome do turno, “Folga”, “F”, “Day Off”, “Férias”,
              “Atestado”, “Falta” ou “BH”.
            </li>
            <li>
              <strong className="text-foreground">Lista</strong> (modelo do sistema): uma linha por
              funcionário e dia, com Funcionário, Data, Tipo, Entrada, Saída e Intervalo.
            </li>
          </ul>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => downloadCsv('modelo-importacao-escala.csv', templateCsv())}
          >
            <Download aria-hidden />
            Baixar modelo
          </Button>
          <div className="flex items-center gap-2">
            <Label htmlFor="reference-year" className="text-xs font-normal text-muted-foreground">
              Ano das datas sem ano
            </Label>
            <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
              <SelectTrigger id="reference-year" size="sm" className="w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[currentYear - 1, currentYear, currentYear + 1].map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <FormRootError message={error} />

      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
      </DialogFooter>
    </div>
  )
}
