/** Caracteres sem ambiguidade visual (sem 0/O, 1/l/I) para leitura em voz alta ou papel. */
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const LOWER = 'abcdefghijkmnopqrstuvwxyz'
const DIGITS = '23456789'
const ALL = UPPER + LOWER + DIGITS

function randomIndex(max: number): number {
  // Rejeição para evitar viés de módulo.
  const limit = Math.floor(0x100000000 / max) * max
  const buffer = new Uint32Array(1)
  let value: number
  do {
    crypto.getRandomValues(buffer)
    value = buffer[0] as number
  } while (value >= limit)
  return value % max
}

function pick(chars: string): string {
  return chars[randomIndex(chars.length)] as string
}

/**
 * Gera senha temporária forte com CSPRNG, garantindo ao menos uma maiúscula,
 * uma minúscula e um dígito (política do Supabase Auth configurada).
 */
export function generateTemporaryPassword(length = 14): string {
  if (length < 10) throw new RangeError('A senha deve ter ao menos 10 caracteres.')
  const chars = [pick(UPPER), pick(LOWER), pick(DIGITS)]
  while (chars.length < length) chars.push(pick(ALL))
  // Embaralhamento Fisher–Yates.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1)
    ;[chars[i], chars[j]] = [chars[j] as string, chars[i] as string]
  }
  return chars.join('')
}
