import { describe, expect, it } from 'vitest'

import { buildBulkPayload, type BulkEntryFields } from '@/features/schedules/bulk-entries'

const WORK: BulkEntryFields = {
  entry_type: 'work',
  shift_template_id: null,
  start_time: '21:20',
  end_time: '06:20',
  break_minutes: 60,
  is_special: false,
  notes: null,
}

const employee = (
  id: string,
  name: string,
  hire: string | null = null,
  end: string | null = null,
) => ({
  id,
  full_name: name,
  hire_date: hire,
  termination_date: end,
})

describe('buildBulkPayload', () => {
  it('gera um lançamento por funcionário × dia, com o nome como rótulo', () => {
    const { items, outsideContract } = buildBulkPayload(
      [employee('e1', 'Ana'), employee('e2', 'Bruno')],
      ['2026-12-09', '2026-12-08', '2026-12-08'],
      WORK,
    )
    expect(outsideContract).toEqual([])
    expect(items.map((item) => [item.row, item.employee_id, item.work_date])).toEqual([
      ['Ana', 'e1', '2026-12-08'],
      ['Ana', 'e1', '2026-12-09'],
      ['Bruno', 'e2', '2026-12-08'],
      ['Bruno', 'e2', '2026-12-09'],
    ])
    expect(items[0]).toMatchObject({ entry_type: 'work', start_time: '21:20', break_minutes: 60 })
  })

  it('deixa de fora dias antes da admissão e após o desligamento', () => {
    const { items, outsideContract } = buildBulkPayload(
      [employee('e1', 'Ana', '2026-12-09'), employee('e2', 'Bruno', null, '2026-12-08')],
      ['2026-12-08', '2026-12-09'],
      { ...WORK, entry_type: 'bonus_day_off', start_time: null, end_time: null, break_minutes: 0 },
    )
    expect(items.map((item) => `${item.row} ${item.work_date}`)).toEqual([
      'Ana 2026-12-09',
      'Bruno 2026-12-08',
    ])
    expect(outsideContract).toEqual([
      { employeeName: 'Ana', date: '2026-12-08' },
      { employeeName: 'Bruno', date: '2026-12-09' },
    ])
  })
})
