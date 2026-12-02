import { AppError } from '@/lib/errors'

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
