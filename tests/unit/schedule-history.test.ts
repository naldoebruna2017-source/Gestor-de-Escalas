import { describe, expect, it } from 'vitest'

import { describeEntry, describeHistoryEvent } from '@/features/schedules/history'

const base = { employee_name: 'Ana Lima', changed_fields: null, old_data: null, new_data: null }

describe('describeEntry', () => {
  it('descreve trabalho, jornada noturna e ausências', () => {
    expect(
      describeEntry({ entry_type: 'work', start_time: '18:00:00', end_time: '02:00:00' }),
    ).toBe('18:00 – 02:00 (+1)')
    expect(
      describeEntry({
        entry_type: 'work',
        start_time: '10:00',
        end_time: '14:00',
        is_special: true,
      }),
    ).toBe('10:00 – 14:00 (especial)')
    expect(describeEntry({ entry_type: 'day_off' })).toBe('Folga')
    expect(describeEntry({ entry_type: 'medical_leave' })).toBe('Atestado')
  })
})

describe('describeHistoryEvent', () => {
  it('descreve inclusão e exclusão de lançamentos', () => {
    expect(
      describeHistoryEvent({
        ...base,
        table_name: 'schedule_entries',
        action: 'insert',
        new_data: {
          entry_type: 'work',
          start_time: '18:00:00',
          end_time: '02:00:00',
          work_date: '2026-12-08',
        },
      }),
    ).toEqual({ title: 'Adicionou 18:00 – 02:00 (+1) para Ana Lima', detail: '08/12/2026' })

    expect(
      describeHistoryEvent({
        ...base,
        table_name: 'schedule_entries',
        action: 'delete',
        old_data: { entry_type: 'day_off', work_date: '2026-12-09' },
      }),
    ).toEqual({ title: 'Removeu Folga de Ana Lima', detail: '09/12/2026' })
  })

  it('descreve alterações com antes e depois, ignorando campos técnicos', () => {
    expect(
      describeHistoryEvent({
        ...base,
        table_name: 'schedule_entries',
        action: 'update',
        changed_fields: ['end_time', 'ends_at', 'is_overnight'],
        old_data: {
          entry_type: 'work',
          start_time: '18:00',
          end_time: '23:00',
          work_date: '2026-12-08',
        },
        new_data: {
          entry_type: 'work',
          start_time: '18:00',
          end_time: '02:00',
          work_date: '2026-12-08',
        },
      }),
    ).toEqual({
      title: 'Alterou término de Ana Lima',
      detail: '08/12/2026 · 18:00 – 23:00 → 18:00 – 02:00 (+1)',
    })
  })

  it('descreve eventos do período e oculta ruído', () => {
    const period = { ...base, table_name: 'schedule_periods', employee_name: null }
    expect(describeHistoryEvent({ ...period, action: 'insert' })).toEqual({
      title: 'Criou a escala da semana',
    })
    expect(
      describeHistoryEvent({
        ...period,
        action: 'update',
        changed_fields: ['has_unpublished_changes', 'published_at', 'published_version', 'status'],
        new_data: { published_version: 2, status: 'published' },
      }),
    ).toEqual({ title: 'Publicou a versão 2' })
    expect(
      describeHistoryEvent({
        ...period,
        action: 'update',
        changed_fields: ['has_unpublished_changes'],
      }),
    ).toBeNull()
    expect(
      describeHistoryEvent({
        ...base,
        table_name: 'schedule_entries',
        action: 'update',
        changed_fields: ['starts_at'],
      }),
    ).toBeNull()
  })
})
