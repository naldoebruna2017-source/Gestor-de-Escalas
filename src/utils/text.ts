/** Normaliza texto para busca: minúsculas e sem acentos. */
export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

/** Verifica se todos os termos da busca aparecem em algum dos campos. */
export function matchesSearch(query: string, fields: Array<string | null | undefined>): boolean {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean)
  if (terms.length === 0) return true
  const haystack = normalizeSearch(fields.filter(Boolean).join(' '))
  return terms.every((term) => haystack.includes(term))
}

/** Converte string vazia/espaços em null (campos opcionais no banco). */
export function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

/** Comparação de texto em português (ordem alfabética correta com acentos). */
export const compareText = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })
  .compare

/**
 * Complemento do nome na escala: o apelido ("Nome na escala"), quando
 * preenchido e diferente do nome completo. O nome completo é sempre o
 * principal, para que um apelido genérico (ex.: "Noite") não esconda quem é.
 */
export function employeeNickname(employee: {
  full_name: string
  display_name: string | null
}): string | null {
  const nickname = emptyToNull(employee.display_name)
  if (!nickname || normalizeSearch(nickname) === normalizeSearch(employee.full_name)) return null
  return nickname
}
