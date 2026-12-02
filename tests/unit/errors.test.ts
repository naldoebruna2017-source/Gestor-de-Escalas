import { describe, expect, it } from 'vitest'

import { AppError, toUserMessage } from '@/lib/errors'

describe('toUserMessage', () => {
  it('traduz unicidade pela constraint', () => {
    expect(
      toUserMessage({
        code: '23505',
        message: 'duplicate key value violates unique constraint "departments_name_active_key"',
      }),
    ).toBe('Já existe um setor com este nome.')
  })

  it('traduz sobreposição de turnos', () => {
    expect(
      toUserMessage({
        code: '23P01',
        message:
          'conflicting key value violates exclusion constraint "schedule_entries_no_overlap"',
      }),
    ).toBe('O funcionário já possui um turno neste horário.')
  })

  it('repassa mensagens em português dos triggers', () => {
    expect(
      toUserMessage({ code: '23514', message: 'Setor em uso por 2 funcionário(s) ativo(s).' }),
    ).toBe('Setor em uso por 2 funcionário(s) ativo(s).')
    expect(
      toUserMessage({ code: '42501', message: 'Somente administradores podem alterar papel.' }),
    ).toBe('Somente administradores podem alterar papel.')
  })

  it('traduz mensagens nativas do PostgreSQL pelo SQLSTATE', () => {
    expect(
      toUserMessage({
        code: '42501',
        message: 'new row violates row-level security policy for table "x"',
      }),
    ).toBe('Você não tem permissão para esta operação.')
    expect(
      toUserMessage({
        code: '23514',
        message: 'new row for relation "x" violates check constraint "y"',
      }),
    ).toBe('Dados inválidos.')
  })

  it('usa a mensagem de AppError e trata falha de rede', () => {
    expect(toUserMessage(new AppError('Mensagem pronta.'))).toBe('Mensagem pronta.')
    expect(toUserMessage(new TypeError('Failed to fetch'))).toMatch(/Sem conexão/)
  })

  it('não vaza mensagens desconhecidas', () => {
    expect(toUserMessage(new Error('stack interna'))).toBe(
      'Não foi possível concluir a operação. Tente novamente.',
    )
    expect(toUserMessage(null, 'Padrão')).toBe('Padrão')
  })
})
