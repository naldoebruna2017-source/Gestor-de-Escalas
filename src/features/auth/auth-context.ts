import { createContext } from 'react'
import type { Session, User } from '@supabase/supabase-js'

import type { AppRole, Profile } from '@/types/domain'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

export type AuthContextValue = {
  status: AuthStatus
  session: Session | null
  user: User | null
  profile: Profile | null
  /** Papel efetivo: nulo quando o perfil está inativo ou ainda carregando. */
  role: AppRole | null
  profileLoading: boolean
  profileError: Error | null
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

export const profileQueryKey = (userId: string | undefined) => ['profile', userId] as const

export const AuthContext = createContext<AuthContextValue | null>(null)
