import { AppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase'
import { ensureAffected } from '@/services/service-utils'
import type { Tables, TablesInsert, TablesUpdate } from '@/types/database.types'
import type { AbsenceStatus } from '@/types/domain'

export const ABSENCE_BUCKET = 'absence-documents'
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024
export const ALLOWED_DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

export type AbsenceWithEmployee = Tables<'absences'> & {
  employee: Pick<
    Tables<'employees'>,
    'id' | 'full_name' | 'display_name' | 'color' | 'deleted_at' | 'department_id'
  > | null
}

const SELECT =
  '*, employee:employees(id, full_name, display_name, color, deleted_at, department_id)'

/** Ausências que se sobrepõem ao intervalo [from, to]. */
export async function listAbsences(from: string, to: string): Promise<AbsenceWithEmployee[]> {
  const { data, error } = await getSupabase()
    .from('absences')
    .select(SELECT)
    .lte('start_date', to)
    .gte('end_date', from)
    .order('start_date', { ascending: false })
  if (error) throw error
  return data as unknown as AbsenceWithEmployee[]
}

/** Ausências aprovadas no intervalo (usadas na grade da escala). */
export async function listApprovedAbsences(
  from: string,
  to: string,
): Promise<Tables<'absences'>[]> {
  const { data, error } = await getSupabase()
    .from('absences')
    .select('*')
    .eq('status', 'approved')
    .lte('start_date', to)
    .gte('end_date', from)
  if (error) throw error
  return data
}

export async function createAbsence(row: TablesInsert<'absences'>): Promise<Tables<'absences'>> {
  const { data, error } = await getSupabase().from('absences').insert(row).select().single()
  if (error) throw error
  return data
}

export async function updateAbsence(id: string, patch: TablesUpdate<'absences'>): Promise<void> {
  const { data, error } = await getSupabase()
    .from('absences')
    .update(patch)
    .eq('id', id)
    .select('id')
  if (error) throw error
  ensureAffected(data)
}

export async function setAbsenceStatus(id: string, status: AbsenceStatus): Promise<void> {
  await updateAbsence(id, { status })
}

export function validateDocument(file: File): string | null {
  if (!ALLOWED_DOCUMENT_TYPES.includes(file.type)) return 'Envie um PDF ou imagem (JPG, PNG, WEBP).'
  if (file.size > MAX_DOCUMENT_BYTES) return 'O arquivo deve ter no máximo 5 MB.'
  return null
}

function safeFileName(name: string): string {
  const normalized = name.normalize('NFD').replace(/\p{Diacritic}/gu, '')
  const cleaned = normalized.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-')
  return cleaned.slice(-80) || 'comprovante'
}

/** Caminho no bucket: "<funcionário>/<ausência>/<momento>-<arquivo>" (exigido pelas políticas). */
export function documentPath(
  employeeId: string,
  absenceId: string,
  fileName: string,
  now = Date.now(),
) {
  return `${employeeId}/${absenceId}/${now}-${safeFileName(fileName)}`
}

/** Envia o comprovante e o vincula à ausência. */
export async function attachDocument(
  absence: Pick<Tables<'absences'>, 'id' | 'employee_id' | 'document_path'>,
  file: File,
): Promise<string> {
  const problem = validateDocument(file)
  if (problem) throw new AppError(problem)
  const supabase = getSupabase()
  const path = documentPath(absence.employee_id, absence.id, file.name)
  const { error: uploadError } = await supabase.storage
    .from(ABSENCE_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false })
  if (uploadError) throw new AppError('Não foi possível enviar o comprovante.')

  try {
    await updateAbsence(absence.id, { document_path: path })
  } catch (error) {
    await supabase.storage.from(ABSENCE_BUCKET).remove([path])
    throw error
  }
  // Remove o arquivo anterior somente após o novo estar vinculado.
  if (absence.document_path) {
    await supabase.storage.from(ABSENCE_BUCKET).remove([absence.document_path])
  }
  return path
}

/** URL temporária (5 minutos) para visualizar o comprovante. */
export async function getDocumentUrl(path: string): Promise<string> {
  const { data, error } = await getSupabase()
    .storage.from(ABSENCE_BUCKET)
    .createSignedUrl(path, 300)
  if (error || !data) throw new AppError('Não foi possível abrir o comprovante.')
  return data.signedUrl
}
