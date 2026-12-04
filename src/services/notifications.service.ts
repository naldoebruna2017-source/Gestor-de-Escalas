import { getSupabase } from '@/lib/supabase'
import type { Tables } from '@/types/database.types'

export type AppNotification = Tables<'notifications'>

/** Notificações do usuário autenticado (RLS: somente as próprias). */
export async function listNotifications(limit = 30): Promise<AppNotification[]> {
  const { data, error } = await getSupabase()
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data
}

export async function markNotificationsRead(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const { error } = await getSupabase()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', ids)
    .is('read_at', null)
  if (error) throw error
}
