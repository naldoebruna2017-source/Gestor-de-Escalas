import { describe, expect, it } from 'vitest'

import { formatDurationInput, maskDate, maskTime, parseDuration } from '@/utils/masks'
import { generateTemporaryPassword } from '@/utils/password'
import {
  compareText,
  employeeNickname,
  emptyToNull,
  matchesSearch,
  normalizeSearch,
} from '@/utils/text'

describe('máscaras', () => {
  it('formata data progressivamente', () => {
    expect(maskDate('0')).toBe('0')
    expect(maskDate('0112')).toBe('01/12')
    expect(maskDate('01122026')).toBe('01/12/2026')
    expect(maskDate('01/12/2026999')).toBe('01/12/2026')
    expect(maskDate('ab01c12')).toBe('01/12')
  })

  it('formata horário progressivamente', () => {
    expect(maskTime('2')).toBe('2')
    expect(maskTime('223')).toBe('22:3')
    expect(maskTime('22:30:59')).toBe('22:30')
  })

  it('converte durações HH:MM', () => {
    expect(parseDuration('44:00')).toBe(2640)
    expect(parseDuration('07:30')).toBe(450)
    expect(parseDuration('7:60')).toBeNull()
    expect(parseDuration('abc')).toBeNull()
    expect(formatDurationInput(2640)).toBe('44:00')
    expect(formatDurationInput(450)).toBe('07:30')
  })
})

describe('texto', () => {
  it('busca sem acentos, por todos os termos', () => {
    expect(normalizeSearch('  Conceição ')).toBe('conceicao')
    expect(matchesSearch('joao cozinha', ['João Silva', 'Cozinha'])).toBe(true)
    expect(matchesSearch('joao bar', ['João Silva', 'Cozinha'])).toBe(false)
    expect(matchesSearch('', [null])).toBe(true)
  })

  it('ordena em português e normaliza vazios', () => {
    expect(['Érica', 'Ana', 'Bruno'].sort(compareText)).toEqual(['Ana', 'Bruno', 'Érica'])
    expect(emptyToNull('   ')).toBeNull()
    expect(emptyToNull(' a ')).toBe('a')
  })
})

describe('generateTemporaryPassword', () => {
  it('atende à política de senha e varia a cada chamada', () => {
    const generated = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const password = generateTemporaryPassword()
      expect(password).toHaveLength(14)
      expect(password).toMatch(/[a-z]/)
      expect(password).toMatch(/[A-Z]/)
      expect(password).toMatch(/\d/)
      expect(password).not.toMatch(/[0O1lI]/)
      generated.add(password)
    }
    expect(generated.size).toBe(200)
  })

  it('recusa tamanho menor que o mínimo', () => {
    expect(() => generateTemporaryPassword(8)).toThrow(RangeError)
  })
})

describe('employeeNickname', () => {
  it('devolve o apelido só quando preenchido e diferente do nome', () => {
    expect(employeeNickname({ full_name: 'Ronaldo', display_name: 'Noite' })).toBe('Noite')
    expect(employeeNickname({ full_name: 'Ronaldo', display_name: null })).toBeNull()
    expect(employeeNickname({ full_name: 'Ronaldo', display_name: '  ' })).toBeNull()
    expect(employeeNickname({ full_name: 'Vinícius', display_name: 'vinicius' })).toBeNull()
  })
})
