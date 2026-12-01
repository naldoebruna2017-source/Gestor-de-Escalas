/**
 * ⚠️ DADOS DE DEMONSTRAÇÃO — TEMPORÁRIOS.
 *
 * Usados exclusivamente para validar o layout do dashboard na Fase 1.
 * Não são persistidos e não representam funcionários reais. Este arquivo
 * será removido quando o dashboard passar a consumir o banco (Fase 4).
 */
import type { ScheduleEntryType } from '@/types/domain'

export const IS_DEMO_DATA = true

export type DemoStat = {
  key: 'active' | 'scheduledToday' | 'offToday' | 'weeklyHours'
  label: string
  value: string
  hint: string
}

export const demoStats: DemoStat[] = [
  { key: 'active', label: 'Funcionários ativos', value: '14', hint: '2 em férias' },
  { key: 'scheduledToday', label: 'Escalados hoje', value: '9', hint: '3 no turno da noite' },
  { key: 'offToday', label: 'Folgas hoje', value: '3', hint: '1 atestado' },
  {
    key: 'weeklyHours',
    label: 'Horas na semana',
    value: '498h',
    hint: 'de 528h contratadas',
  },
]

export type DemoDailyHours = { day: string; dayLong: string; hours: number }

export const demoWeeklyHours: DemoDailyHours[] = [
  { day: 'Seg', dayLong: 'Segunda-feira', hours: 52 },
  { day: 'Ter', dayLong: 'Terça-feira', hours: 56 },
  { day: 'Qua', dayLong: 'Quarta-feira', hours: 61 },
  { day: 'Qui', dayLong: 'Quinta-feira', hours: 72 },
  { day: 'Sex', dayLong: 'Sexta-feira', hours: 92 },
  { day: 'Sáb', dayLong: 'Sábado', hours: 98 },
  { day: 'Dom', dayLong: 'Domingo', hours: 67 },
]

export type DemoShift = {
  id: string
  employee: string
  position: string
  type: ScheduleEntryType
  start?: string
  end?: string
  breakMinutes?: number
  special?: boolean
}

export const demoTodayShifts: DemoShift[] = [
  {
    id: '1',
    employee: 'Colaborador A (demo)',
    position: 'Bartender',
    type: 'work',
    start: '18:00',
    end: '02:00',
    breakMinutes: 60,
  },
  {
    id: '2',
    employee: 'Colaborador B (demo)',
    position: 'Garçom',
    type: 'work',
    start: '17:00',
    end: '01:00',
    breakMinutes: 60,
  },
  {
    id: '3',
    employee: 'Colaborador C (demo)',
    position: 'Cozinha',
    type: 'work',
    start: '11:00',
    end: '19:00',
    breakMinutes: 60,
  },
  {
    id: '4',
    employee: 'Colaborador D (demo)',
    position: 'Garçom',
    type: 'work',
    start: '20:00',
    end: '04:00',
    breakMinutes: 60,
    special: true,
  },
  { id: '5', employee: 'Colaborador E (demo)', position: 'Caixa', type: 'day_off' },
  { id: '6', employee: 'Colaborador F (demo)', position: 'Cozinha', type: 'medical_leave' },
]

export type DemoAbsence = {
  id: string
  employee: string
  type: ScheduleEntryType
  /** Deslocamento em dias a partir de hoje (mantém as datas coerentes). */
  startOffset: number
  endOffset: number
}

export const demoUpcomingAbsences: DemoAbsence[] = [
  { id: 'a1', employee: 'Colaborador G (demo)', type: 'vacation', startOffset: 3, endOffset: 17 },
  { id: 'a2', employee: 'Colaborador E (demo)', type: 'time_bank', startOffset: 5, endOffset: 5 },
  { id: 'a3', employee: 'Colaborador B (demo)', type: 'day_off', startOffset: 6, endOffset: 6 },
]
