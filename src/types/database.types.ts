/**
 * Tipos do banco de dados no formato gerado por `supabase gen types typescript`.
 *
 * Este arquivo espelha as migrations em `supabase/migrations`. Após vincular o
 * projeto Supabase, regenere-o com `npm run db:types` — não edite manualmente
 * sem atualizar as migrations correspondentes.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

type Timestamps = {
  created_at: string
  updated_at: string
}

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Timestamps & {
          id: string
          email: string | null
          full_name: string
          role: Database['public']['Enums']['app_role']
          is_active: boolean
          must_change_password: boolean
        }
        Insert: Partial<Timestamps> & {
          id: string
          email?: string | null
          full_name?: string
          role?: Database['public']['Enums']['app_role']
          is_active?: boolean
          must_change_password?: boolean
        }
        Update: Partial<Timestamps> & {
          id?: string
          email?: string | null
          full_name?: string
          role?: Database['public']['Enums']['app_role']
          is_active?: boolean
          must_change_password?: boolean
        }
        Relationships: []
      }
      business_settings: {
        Row: Timestamps & {
          id: number
          business_name: string
          timezone: string
          week_starts_on: number
          night_period_start: string
          night_period_end: string
          max_daily_work_minutes: number
          standard_daily_work_minutes: number
          standard_weekly_work_minutes: number
          min_rest_between_shifts_minutes: number
          break_required_after_minutes: number
          min_break_minutes: number
          updated_by: string | null
        }
        Insert: Partial<Database['public']['Tables']['business_settings']['Row']>
        Update: Partial<Database['public']['Tables']['business_settings']['Row']>
        Relationships: [
          {
            foreignKeyName: 'business_settings_updated_by_fkey'
            columns: ['updated_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      departments: {
        Row: Timestamps & {
          id: string
          name: string
          description: string | null
          deleted_at: string | null
        }
        Insert: Partial<Timestamps> & {
          id?: string
          name: string
          description?: string | null
          deleted_at?: string | null
        }
        Update: Partial<Database['public']['Tables']['departments']['Row']>
        Relationships: []
      }
      positions: {
        Row: Timestamps & {
          id: string
          department_id: string | null
          name: string
          description: string | null
          deleted_at: string | null
        }
        Insert: Partial<Timestamps> & {
          id?: string
          department_id?: string | null
          name: string
          description?: string | null
          deleted_at?: string | null
        }
        Update: Partial<Database['public']['Tables']['positions']['Row']>
        Relationships: [
          {
            foreignKeyName: 'positions_department_id_fkey'
            columns: ['department_id']
            isOneToOne: false
            referencedRelation: 'departments'
            referencedColumns: ['id']
          },
        ]
      }
      employees: {
        Row: Timestamps & {
          id: string
          profile_id: string | null
          full_name: string
          display_name: string | null
          registration_code: string | null
          email: string | null
          phone: string | null
          department_id: string | null
          position_id: string | null
          status: Database['public']['Enums']['employment_status']
          hire_date: string | null
          termination_date: string | null
          contract_weekly_minutes: number
          color: string | null
          notes: string | null
          deleted_at: string | null
        }
        Insert: Partial<Timestamps> & {
          id?: string
          profile_id?: string | null
          full_name: string
          display_name?: string | null
          registration_code?: string | null
          email?: string | null
          phone?: string | null
          department_id?: string | null
          position_id?: string | null
          status?: Database['public']['Enums']['employment_status']
          hire_date?: string | null
          termination_date?: string | null
          contract_weekly_minutes?: number
          color?: string | null
          notes?: string | null
          deleted_at?: string | null
        }
        Update: Partial<Database['public']['Tables']['employees']['Insert']>
        Relationships: [
          {
            foreignKeyName: 'employees_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'employees_department_id_fkey'
            columns: ['department_id']
            isOneToOne: false
            referencedRelation: 'departments'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'employees_position_id_fkey'
            columns: ['position_id']
            isOneToOne: false
            referencedRelation: 'positions'
            referencedColumns: ['id']
          },
        ]
      }
      shift_templates: {
        Row: Timestamps & {
          id: string
          name: string
          code: string | null
          start_time: string
          end_time: string
          break_minutes: number
          gross_minutes: number | null
          is_overnight: boolean | null
          is_special: boolean
          color: string | null
          department_id: string | null
          is_active: boolean
          deleted_at: string | null
        }
        Insert: Partial<Timestamps> & {
          id?: string
          name: string
          code?: string | null
          start_time: string
          end_time: string
          break_minutes?: number
          is_special?: boolean
          color?: string | null
          department_id?: string | null
          is_active?: boolean
          deleted_at?: string | null
        }
        Update: Partial<Database['public']['Tables']['shift_templates']['Insert']>
        Relationships: [
          {
            foreignKeyName: 'shift_templates_department_id_fkey'
            columns: ['department_id']
            isOneToOne: false
            referencedRelation: 'departments'
            referencedColumns: ['id']
          },
        ]
      }
      schedule_periods: {
        Row: Timestamps & {
          id: string
          start_date: string
          end_date: string
          status: Database['public']['Enums']['schedule_period_status']
          published_version: number
          published_at: string | null
          published_by: string | null
          has_unpublished_changes: boolean
          notes: string | null
          created_by: string | null
          deleted_at: string | null
        }
        Insert: Partial<Timestamps> & {
          id?: string
          start_date: string
          end_date: string
          status?: Database['public']['Enums']['schedule_period_status']
          published_version?: number
          published_at?: string | null
          published_by?: string | null
          has_unpublished_changes?: boolean
          notes?: string | null
          created_by?: string | null
          deleted_at?: string | null
        }
        Update: Partial<Database['public']['Tables']['schedule_periods']['Insert']>
        Relationships: [
          {
            foreignKeyName: 'schedule_periods_published_by_fkey'
            columns: ['published_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'schedule_periods_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      schedule_entries: {
        Row: Timestamps & {
          id: string
          period_id: string
          employee_id: string
          work_date: string
          entry_type: Database['public']['Enums']['schedule_entry_type']
          shift_template_id: string | null
          start_time: string | null
          end_time: string | null
          break_minutes: number
          starts_at: string | null
          ends_at: string | null
          is_overnight: boolean | null
          is_special: boolean
          notes: string | null
          created_by: string | null
          updated_by: string | null
        }
        Insert: Partial<Timestamps> & {
          id?: string
          period_id: string
          employee_id: string
          work_date: string
          entry_type?: Database['public']['Enums']['schedule_entry_type']
          shift_template_id?: string | null
          start_time?: string | null
          end_time?: string | null
          break_minutes?: number
          is_special?: boolean
          notes?: string | null
          created_by?: string | null
          updated_by?: string | null
        }
        Update: Partial<Database['public']['Tables']['schedule_entries']['Insert']>
        Relationships: [
          {
            foreignKeyName: 'schedule_entries_period_id_fkey'
            columns: ['period_id']
            isOneToOne: false
            referencedRelation: 'schedule_periods'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'schedule_entries_employee_id_fkey'
            columns: ['employee_id']
            isOneToOne: false
            referencedRelation: 'employees'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'schedule_entries_shift_template_id_fkey'
            columns: ['shift_template_id']
            isOneToOne: false
            referencedRelation: 'shift_templates'
            referencedColumns: ['id']
          },
        ]
      }
      published_schedule_entries: {
        Row: {
          id: string
          period_id: string
          version: number
          source_entry_id: string | null
          employee_id: string
          work_date: string
          entry_type: Database['public']['Enums']['schedule_entry_type']
          shift_template_id: string | null
          start_time: string | null
          end_time: string | null
          break_minutes: number
          starts_at: string | null
          ends_at: string | null
          is_overnight: boolean | null
          is_special: boolean
          notes: string | null
          published_at: string
          published_by: string | null
        }
        // Escrita exclusiva por funções do servidor.
        Insert: never
        Update: never
        Relationships: [
          {
            foreignKeyName: 'published_schedule_entries_period_id_fkey'
            columns: ['period_id']
            isOneToOne: false
            referencedRelation: 'schedule_periods'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'published_schedule_entries_employee_id_fkey'
            columns: ['employee_id']
            isOneToOne: false
            referencedRelation: 'employees'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'published_schedule_entries_shift_template_id_fkey'
            columns: ['shift_template_id']
            isOneToOne: false
            referencedRelation: 'shift_templates'
            referencedColumns: ['id']
          },
        ]
      }
      absences: {
        Row: Timestamps & {
          id: string
          employee_id: string
          absence_type: Database['public']['Enums']['absence_type']
          start_date: string
          end_date: string
          status: Database['public']['Enums']['absence_status']
          reason: string | null
          document_path: string | null
          requested_by: string | null
          reviewed_by: string | null
          reviewed_at: string | null
        }
        Insert: Partial<Timestamps> & {
          id?: string
          employee_id: string
          absence_type: Database['public']['Enums']['absence_type']
          start_date: string
          end_date: string
          status?: Database['public']['Enums']['absence_status']
          reason?: string | null
          document_path?: string | null
          requested_by?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
        }
        Update: Partial<Database['public']['Tables']['absences']['Insert']>
        Relationships: [
          {
            foreignKeyName: 'absences_employee_id_fkey'
            columns: ['employee_id']
            isOneToOne: false
            referencedRelation: 'employees'
            referencedColumns: ['id']
          },
        ]
      }
      notifications: {
        Row: {
          id: string
          recipient_id: string
          type: Database['public']['Enums']['notification_type']
          title: string
          body: string | null
          data: Json
          read_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          recipient_id: string
          type?: Database['public']['Enums']['notification_type']
          title: string
          body?: string | null
          data?: Json
          read_at?: string | null
          created_at?: string
        }
        // Destinatários só podem atualizar read_at (privilégio de coluna).
        Update: {
          read_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'notifications_recipient_id_fkey'
            columns: ['recipient_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      audit_logs: {
        Row: {
          id: number
          table_name: string
          record_id: string
          action: Database['public']['Enums']['audit_action']
          old_data: Json | null
          new_data: Json | null
          changed_fields: string[] | null
          actor_id: string | null
          actor_source: string
          created_at: string
        }
        // Escrita exclusiva por trigger.
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      copy_schedule_period: {
        Args: { p_source_period_id: string; p_target_period_id: string; p_replace?: boolean }
        Returns: Json
      }
      publish_schedule_period: {
        Args: { p_period_id: string }
        Returns: Json
      }
      get_schedule_period_history: {
        Args: { p_period_id: string; p_limit?: number }
        Returns: {
          id: number
          table_name: string
          action: Database['public']['Enums']['audit_action']
          changed_fields: string[] | null
          old_data: Json | null
          new_data: Json | null
          actor_id: string | null
          actor_name: string
          employee_name: string | null
          created_at: string
        }[]
      }
    }
    Enums: {
      app_role: 'admin' | 'manager' | 'employee'
      employment_status: 'active' | 'on_leave' | 'terminated'
      schedule_period_status: 'draft' | 'published' | 'archived'
      schedule_entry_type:
        'work' | 'day_off' | 'vacation' | 'medical_leave' | 'absence' | 'time_bank'
      absence_type: 'day_off' | 'vacation' | 'medical_leave' | 'absence' | 'time_bank'
      absence_status: 'pending' | 'approved' | 'rejected' | 'cancelled'
      notification_type: 'schedule_published' | 'schedule_changed' | 'absence_updated' | 'general'
      audit_action: 'insert' | 'update' | 'delete'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database['public']

export type Tables<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Row']
export type TablesInsert<T extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][T]['Insert']
export type TablesUpdate<T extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][T]['Update']
export type Enums<T extends keyof PublicSchema['Enums']> = PublicSchema['Enums'][T]
