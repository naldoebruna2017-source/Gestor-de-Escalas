import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthContext, type AuthContextValue } from '@/features/auth/auth-context'
import type { AppRole, Profile } from '@/types/domain'

export function buildAuth(
  overrides: Partial<AuthContextValue> & { role?: AppRole | null } = {},
): AuthContextValue {
  const role = overrides.role === undefined ? 'manager' : overrides.role
  const profile: Profile | null = role
    ? {
        id: 'user-1',
        email: 'gerente@teste.local',
        full_name: 'Gerente Teste',
        role,
        is_active: true,
        must_change_password: false,
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      }
    : null
  return {
    status: 'authenticated',
    session: null,
    user: null,
    profile,
    role,
    profileLoading: false,
    profileError: null,
    signIn: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  })
}

export function renderWithProviders(
  ui: ReactNode,
  {
    auth = buildAuth(),
    route = '/',
    queryClient = createTestQueryClient(),
  }: { auth?: AuthContextValue; route?: string; queryClient?: QueryClient } = {},
) {
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={auth}>
          <TooltipProvider>
            <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
          </TooltipProvider>
        </AuthContext.Provider>
      </QueryClientProvider>,
    ),
  }
}
