import { useState } from 'react'
import { CheckCircle2, FileSpreadsheet } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ImportReviewStep } from '@/features/schedule-import/ImportReviewStep'
import { ImportSourceStep, type LoadedWorkbook } from '@/features/schedule-import/ImportSourceStep'
import type { ImportResult } from '@/services/schedule-import.service'
import { formatWeekRange } from '@/utils/week'

type ImportScheduleDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Leva a tela de Escalas para a semana que contém a data. */
  onGoToDate: (date: string) => void
}

/**
 * Importação de escalas por planilha (arquivo .xlsx/.csv ou link do Google
 * Sheets): origem → pré-visualização e associação de funcionários → resultado.
 * Grava somente o rascunho; a publicação continua separada.
 */
export function ImportScheduleDialog({
  open,
  onOpenChange,
  onGoToDate,
}: ImportScheduleDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        {open && (
          <ImportScheduleContent
            onClose={() => onOpenChange(false)}
            onGoToDate={(date) => {
              onOpenChange(false)
              onGoToDate(date)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

type Finished = { result: ImportResult; range: { from: string; to: string } | null }

function ImportScheduleContent({
  onClose,
  onGoToDate,
}: {
  onClose: () => void
  onGoToDate: (date: string) => void
}) {
  const [workbook, setWorkbook] = useState<LoadedWorkbook | null>(null)
  const [finished, setFinished] = useState<Finished | null>(null)

  if (finished) {
    const { result, range } = finished
    return (
      <>
        <DialogHeader>
          <DialogTitle>Escala importada</DialogTitle>
          <DialogDescription>
            Os lançamentos foram gravados no rascunho. Revise na tela de Escalas e publique quando
            estiver pronto.
          </DialogDescription>
        </DialogHeader>
        <Alert>
          <CheckCircle2 className="text-success" aria-hidden />
          <AlertTitle>{result.inserted} lançamento(s) importado(s)</AlertTitle>
          <AlertDescription>
            <ul className="list-disc space-y-0.5 pl-4">
              {range && <li>Período: {formatWeekRange(range.from, range.to)}</li>}
              {result.removed > 0 && (
                <li>{result.removed} lançamento(s) anterior(es) substituído(s)</li>
              )}
              {result.skipped > 0 && <li>{result.skipped} dia(s) já lançado(s) foram mantidos</li>}
              {result.periodsCreated > 0 && (
                <li>{result.periodsCreated} semana(s) de escala criada(s)</li>
              )}
              <li>Todas as alterações ficam registradas no histórico de cada semana.</li>
            </ul>
          </AlertDescription>
        </Alert>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
          {range && <Button onClick={() => onGoToDate(range.from)}>Ver a semana importada</Button>}
        </DialogFooter>
      </>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <FileSpreadsheet className="size-5 text-primary" aria-hidden />
          Importar escala de planilha
        </DialogTitle>
        <DialogDescription>
          {workbook
            ? `Confira a pré-visualização de "${workbook.sourceName}". Nada é gravado até você confirmar.`
            : 'Envie um arquivo .xlsx/.csv ou cole o link de uma planilha do Google Sheets.'}
        </DialogDescription>
      </DialogHeader>

      {workbook ? (
        <ImportReviewStep
          workbook={workbook}
          onBack={() => setWorkbook(null)}
          onCancel={onClose}
          onImported={(result, range) => setFinished({ result, range })}
        />
      ) : (
        <ImportSourceStep onLoaded={setWorkbook} onCancel={onClose} />
      )}
    </>
  )
}
