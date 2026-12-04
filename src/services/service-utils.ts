import { FunctionsHttpError } from '@supabase/supabase-js'

import { AppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase'

/**
 * UPDATEs bloqueados por RLS não geram erro no PostgreSQL — apenas não
 * afetam linhas. Toda atualização deve retornar as linhas alteradas e passar
 * por esta verificação para não informar sucesso falso ao usuário.
 */
export function ensureAffected(rows: unknown[] | null): void {
  if (!rows || rows.length === 0) {
    throw new AppError(
      'Registro não encontrado ou você não tem permissão para alterá-lo.',
      'not_affected',
    )
  }
}

/**
 * Chama uma Edge Function e converte falhas em AppError com a mensagem
 * devolvida pela função ({ error, code }) ou com `unavailableMessage`.
 */
export async function invokeEdgeFunction<T>(
  name: string,
  body: Record<string, unknown>,
  unavailableMessage: string,
): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke<T>(name, { body })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      let message = 'Não foi possível concluir a operação.'
      let code: string | undefined
      try {
        const payload = (await error.context.json()) as { error?: string; code?: string }
        message = payload.error ?? message
        code = payload.code
      } catch {
        // Corpo não-JSON: mantém a mensagem padrão.
      }
      throw new AppError(message, code)
    }
    throw new AppError(unavailableMessage)
  }
  return data as T
}
