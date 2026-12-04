import { describe, expect, it, vi } from 'vitest'

import { fetchAllPages } from '@/lib/pagination'

function source(total: number) {
  const rows = Array.from({ length: total }, (_, index) => index)
  return vi.fn(async (from: number, to: number) => ({
    data: rows.slice(from, to + 1),
    error: null,
  }))
}

describe('fetchAllPages', () => {
  it('lê todas as páginas, inclusive quando o total é múltiplo do tamanho da página', async () => {
    const exact = source(2000)
    await expect(fetchAllPages(exact, { pageSize: 1000 })).resolves.toHaveLength(2000)
    expect(exact).toHaveBeenCalledTimes(3) // a 3ª página vazia confirma o fim
    expect(exact).toHaveBeenNthCalledWith(2, 1000, 1999)

    const partial = source(2500)
    await expect(fetchAllPages(partial, { pageSize: 1000 })).resolves.toHaveLength(2500)
    expect(partial).toHaveBeenCalledTimes(3)
  })

  it('propaga erros e limita o volume total', async () => {
    const failing = vi.fn(async () => ({ data: null, error: { code: '42501' } }))
    await expect(fetchAllPages(failing)).rejects.toEqual({ code: '42501' })
    await expect(fetchAllPages(source(50), { pageSize: 10, maxRows: 20 })).rejects.toThrow(
      /Reduza o intervalo/,
    )
  })
})
