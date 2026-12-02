/** Chaves de cache do TanStack Query, centralizadas para invalidação consistente. */
export const queryKeys = {
  profile: (userId: string | undefined) => ['profile', userId] as const,
  businessSettings: ['business-settings'] as const,
  departments: {
    all: ['departments'] as const,
    list: (includeArchived: boolean) => ['departments', 'list', { includeArchived }] as const,
  },
  positions: {
    all: ['positions'] as const,
    list: (includeArchived: boolean) => ['positions', 'list', { includeArchived }] as const,
  },
  employees: {
    all: ['employees'] as const,
    list: (includeArchived: boolean) => ['employees', 'list', { includeArchived }] as const,
  },
  shiftTemplates: {
    all: ['shift-templates'] as const,
    list: (includeArchived: boolean) => ['shift-templates', 'list', { includeArchived }] as const,
  },
  users: {
    all: ['users'] as const,
  },
  schedules: {
    all: ['schedules'] as const,
    periodContaining: (date: string) => ['schedules', 'period', date] as const,
    entries: (from: string, to: string) => ['schedules', 'entries', from, to] as const,
    history: (periodId: string) => ['schedules', 'history', periodId] as const,
  },
}
