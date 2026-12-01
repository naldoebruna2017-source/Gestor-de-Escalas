import { QueryClient } from '@tanstack/react-query'

/** Erros que não devem ser repetidos automaticamente (autorização/validação). */
function isNonRetryable(error: unknown): boolean {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code: unknown }).code)
    // 42501: permissão negada | PGRST301: JWT inválido | 23xxx: integridade
    return code === '42501' || code === 'PGRST301' || code.startsWith('23')
  }
  return false
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: true,
        retry: (failureCount, error) => !isNonRetryable(error) && failureCount < 2,
      },
      mutations: {
        retry: false,
      },
    },
  })
}
