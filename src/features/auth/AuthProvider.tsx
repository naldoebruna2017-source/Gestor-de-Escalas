import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { unsubscribeThisDevice } from '@/lib/push'
import { getSupabase } from '@/lib/supabase'
import { unregisterPushSubscription } from '@/services/push.service'
import * as authService from '@/services/auth.service'
import { AuthContext, type AuthContextValue, type AuthStatus } from '@/features/auth/auth-context'
import { queryKeys } from '@/lib/query-keys'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState<AuthStatus>('loading')

  useEffect(() => {
    const supabase = getSupabase()
    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setStatus(data.session ? 'authenticated' : 'unauthenticated')
    })

    // O callback não deve chamar outras funções do Supabase de forma síncrona.
    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      setStatus(nextSession ? 'authenticated' : 'unauthenticated')
      if (event === 'SIGNED_OUT') {
        queryClient.clear()
      }
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [queryClient])

  const userId = session?.user.id

  const profileQuery = useQuery({
    queryKey: queryKeys.profile(userId),
    queryFn: () => authService.fetchProfile(userId as string),
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
  })

  const signIn = useCallback(async (email: string, password: string) => {
    await authService.signInWithPassword(email, password)
  }, [])

  const signOut = useCallback(async () => {
    // Este aparelho deixa de receber avisos da conta que está saindo.
    try {
      const endpoint = await unsubscribeThisDevice()
      if (endpoint) await unregisterPushSubscription(endpoint)
    } catch {
      // Não impede a saída; a inscrição órfã é removida no próximo envio.
    }
    await authService.signOut()
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    const profile = profileQuery.data ?? null
    return {
      status,
      session,
      user: session?.user ?? null,
      profile,
      role: profile?.is_active ? profile.role : null,
      profileLoading: Boolean(userId) && profileQuery.isPending,
      profileError: profileQuery.error,
      signIn,
      signOut,
    }
  }, [
    status,
    session,
    userId,
    profileQuery.data,
    profileQuery.isPending,
    profileQuery.error,
    signIn,
    signOut,
  ])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
