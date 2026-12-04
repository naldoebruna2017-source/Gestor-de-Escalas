import { AppError } from '@/lib/errors'

/** Limite de linhas por requisição da API do Supabase (PostgREST `max_rows`). */
export const PAGE_SIZE = 1000

type PageResult<T> = { data: T[] | null; error: unknown }

/**
 * Lê todas as páginas de uma consulta. A API devolve no máximo PAGE_SIZE
 * linhas por requisição — sem paginar, resultados maiores seriam truncados
 * em silêncio. A consulta precisa de ordenação determinística.
 */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  { pageSize = PAGE_SIZE, maxRows = 50_000 }: { pageSize?: number; maxRows?: number } = {},
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1)
    if (error) throw error
    const page = data ?? []
    rows.push(...page)
    if (page.length < pageSize) return rows
    if (rows.length >= maxRows) {
      throw new AppError('O período selecionado tem dados demais. Reduza o intervalo do relatório.')
    }
  }
}
