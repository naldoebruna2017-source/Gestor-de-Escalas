import { AppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase'
import { invokeEdgeFunction } from '@/services/service-utils'
import type { Json } from '@/types/database.types'
import type { ScheduleEntryType } from '@/types/domain'

/** replace: substitui os dias importados; fill: mantém os dias já lançados. */
export type ImportMode = 'replace' | 'fill'

/** Lançamento enviado para import_schedule_entries. */
export type ImportPayloadItem = {
  /** Localização na planilha, usada nas mensagens de erro do banco. */
  row: string
  employee_id: string
  work_date: string
  entry_type: ScheduleEntryType
  shift_template_id: string | null
  start_time: string | null
  end_time: string | null
  break_minutes: number
  is_special: boolean
  notes: string | null
}

export type ImportResult = {
  inserted: number
  removed: number
  skipped: number
  periodsCreated: number
  periodIds: string[]
}

/**
 * Baixa uma planilha do Google Sheets (compartilhada por link) como .xlsx,
 * pela Edge Function `sheet-download` — o navegador não acessa o Google
 * diretamente por causa do CORS.
 */
export async function downloadSheetFromLink(url: string): Promise<ArrayBuffer> {
  const data = await invokeEdgeFunction<Blob>(
    'sheet-download',
    { url },
    'Serviço de importação por link indisponível. Verifique se a função foi publicada.',
  )
  if (!(data instanceof Blob)) throw new AppError('Resposta inesperada ao baixar a planilha.')
  return data.arrayBuffer()
}

/** Grava a importação no rascunho (tudo ou nada; validada também no banco). */
export async function importScheduleEntries(
  rows: ImportPayloadItem[],
  mode: ImportMode,
): Promise<ImportResult> {
  const { data, error } = await getSupabase().rpc('import_schedule_entries', {
    p_rows: rows as unknown as Json,
    p_mode: mode,
  })
  if (error) throw error
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AppError('Resposta inesperada ao importar a escala.')
  }
  const result = data as Record<string, unknown>
  return {
    inserted: Number(result.inserted ?? 0),
    removed: Number(result.removed ?? 0),
    skipped: Number(result.skipped ?? 0),
    periodsCreated: Number(result.periods_created ?? 0),
    periodIds: Array.isArray(result.period_ids) ? (result.period_ids as string[]) : [],
  }
}
