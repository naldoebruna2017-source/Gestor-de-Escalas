export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      absences: {
        Row: {
          absence_type: Database["public"]["Enums"]["absence_type"]
          created_at: string
          document_path: string | null
          employee_id: string
          end_date: string
          id: string
          reason: string | null
          requested_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          start_date: string
          status: Database["public"]["Enums"]["absence_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          absence_type: Database["public"]["Enums"]["absence_type"]
          created_at?: string
          document_path?: string | null
          employee_id: string
          end_date: string
          id?: string
          reason?: string | null
          requested_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["absence_status"]
          updated_at?: string
        }
        Update: {
          absence_type?: Database["public"]["Enums"]["absence_type"]
          created_at?: string
          document_path?: string | null
          employee_id?: string
          end_date?: string
          id?: string
          reason?: string | null
          requested_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["absence_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "absences_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "absences_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "absences_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: Database["public"]["Enums"]["audit_action"]
          actor_id: string | null
          actor_source: string
          changed_fields: string[] | null
          created_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          record_id: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: Database["public"]["Enums"]["audit_action"]
          actor_id?: string | null
          actor_source: string
          changed_fields?: string[] | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id: string
          table_name: string
        }
        Update: {
          action?: Database["public"]["Enums"]["audit_action"]
          actor_id?: string | null
          actor_source?: string
          changed_fields?: string[] | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string
          table_name?: string
        }
        Relationships: []
      }
      business_settings: {
        Row: {
          break_required_after_minutes: number
          business_name: string
          created_at: string
          id: number
          max_daily_work_minutes: number
          min_break_minutes: number
          min_rest_between_shifts_minutes: number
          night_period_end: string
          night_period_start: string
          standard_daily_work_minutes: number
          standard_weekly_work_minutes: number
          timezone: string
          updated_at: string
          updated_by: string | null
          week_starts_on: number
        }
        ComputedFields: never
        Insert: {
          break_required_after_minutes?: number
          business_name?: string
          created_at?: string
          id?: number
          max_daily_work_minutes?: number
          min_break_minutes?: number
          min_rest_between_shifts_minutes?: number
          night_period_end?: string
          night_period_start?: string
          standard_daily_work_minutes?: number
          standard_weekly_work_minutes?: number
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          week_starts_on?: number
        }
        Update: {
          break_required_after_minutes?: number
          business_name?: string
          created_at?: string
          id?: number
          max_daily_work_minutes?: number
          min_break_minutes?: number
          min_rest_between_shifts_minutes?: number
          night_period_end?: string
          night_period_start?: string
          standard_daily_work_minutes?: number
          standard_weekly_work_minutes?: number
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          week_starts_on?: number
        }
        Relationships: [
          {
            foreignKeyName: "business_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          created_at: string
          deleted_at: string | null
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      employees: {
        Row: {
          color: string | null
          contract_weekly_minutes: number
          created_at: string
          deleted_at: string | null
          department_id: string | null
          display_name: string | null
          email: string | null
          establishment: string | null
          full_name: string
          hire_date: string | null
          id: string
          notes: string | null
          phone: string | null
          position_id: string | null
          profile_id: string | null
          registration_code: string | null
          status: Database["public"]["Enums"]["employment_status"]
          termination_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          contract_weekly_minutes?: number
          created_at?: string
          deleted_at?: string | null
          department_id?: string | null
          display_name?: string | null
          email?: string | null
          establishment?: string | null
          full_name: string
          hire_date?: string | null
          id?: string
          notes?: string | null
          phone?: string | null
          position_id?: string | null
          profile_id?: string | null
          registration_code?: string | null
          status?: Database["public"]["Enums"]["employment_status"]
          termination_date?: string | null
          updated_at?: string
        }
        Update: {
          color?: string | null
          contract_weekly_minutes?: number
          created_at?: string
          deleted_at?: string | null
          department_id?: string | null
          display_name?: string | null
          email?: string | null
          establishment?: string | null
          full_name?: string
          hire_date?: string | null
          id?: string
          notes?: string | null
          phone?: string | null
          position_id?: string | null
          profile_id?: string | null
          registration_code?: string | null
          status?: Database["public"]["Enums"]["employment_status"]
          termination_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employees_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          data: NonNullable<Json>
          id: string
          push_sent_at: string | null
          read_at: string | null
          recipient_id: string
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          push_sent_at?: string | null
          read_at?: string | null
          recipient_id: string
          title: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Update: {
          body?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          push_sent_at?: string | null
          read_at?: string | null
          recipient_id?: string
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Relationships: [
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      positions: {
        Row: {
          created_at: string
          deleted_at: string | null
          department_id: string | null
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          department_id?: string | null
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          department_id?: string | null
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "positions_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          id: string
          is_active: boolean
          must_change_password: boolean
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
          is_active?: boolean
          must_change_password?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          must_change_password?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      published_schedule_entries: {
        Row: {
          break_minutes: number
          employee_id: string
          end_time: string | null
          ends_at: string | null
          entry_type: Database["public"]["Enums"]["schedule_entry_type"]
          id: string
          is_overnight: boolean | null
          is_special: boolean
          notes: string | null
          period_id: string
          published_at: string
          published_by: string | null
          shift_template_id: string | null
          source_entry_id: string | null
          start_time: string | null
          starts_at: string | null
          version: number
          work_date: string
        }
        ComputedFields: never
        Insert: {
          break_minutes?: number
          employee_id: string
          end_time?: string | null
          ends_at?: string | null
          entry_type: Database["public"]["Enums"]["schedule_entry_type"]
          id?: string
          is_overnight?: never
          is_special?: boolean
          notes?: string | null
          period_id: string
          published_at?: string
          published_by?: string | null
          shift_template_id?: string | null
          source_entry_id?: string | null
          start_time?: string | null
          starts_at?: string | null
          version: number
          work_date: string
        }
        Update: {
          break_minutes?: number
          employee_id?: string
          end_time?: string | null
          ends_at?: string | null
          entry_type?: Database["public"]["Enums"]["schedule_entry_type"]
          id?: string
          is_overnight?: never
          is_special?: boolean
          notes?: string | null
          period_id?: string
          published_at?: string
          published_by?: string | null
          shift_template_id?: string | null
          source_entry_id?: string | null
          start_time?: string | null
          starts_at?: string | null
          version?: number
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "published_schedule_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "published_schedule_entries_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "schedule_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "published_schedule_entries_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "published_schedule_entries_shift_template_id_fkey"
            columns: ["shift_template_id"]
            isOneToOne: false
            referencedRelation: "shift_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_seen_at: string
          p256dh: string
          profile_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_seen_at?: string
          p256dh: string
          profile_id: string
          user_agent?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_seen_at?: string
          p256dh?: string
          profile_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_entries: {
        Row: {
          break_minutes: number
          created_at: string
          created_by: string | null
          employee_id: string
          end_time: string | null
          ends_at: string | null
          entry_type: Database["public"]["Enums"]["schedule_entry_type"]
          id: string
          is_overnight: boolean | null
          is_special: boolean
          notes: string | null
          period_id: string
          shift_template_id: string | null
          start_time: string | null
          starts_at: string | null
          updated_at: string
          updated_by: string | null
          work_date: string
        }
        ComputedFields: never
        Insert: {
          break_minutes?: number
          created_at?: string
          created_by?: string | null
          employee_id: string
          end_time?: string | null
          ends_at?: string | null
          entry_type?: Database["public"]["Enums"]["schedule_entry_type"]
          id?: string
          is_overnight?: never
          is_special?: boolean
          notes?: string | null
          period_id: string
          shift_template_id?: string | null
          start_time?: string | null
          starts_at?: string | null
          updated_at?: string
          updated_by?: string | null
          work_date: string
        }
        Update: {
          break_minutes?: number
          created_at?: string
          created_by?: string | null
          employee_id?: string
          end_time?: string | null
          ends_at?: string | null
          entry_type?: Database["public"]["Enums"]["schedule_entry_type"]
          id?: string
          is_overnight?: never
          is_special?: boolean
          notes?: string | null
          period_id?: string
          shift_template_id?: string | null
          start_time?: string | null
          starts_at?: string | null
          updated_at?: string
          updated_by?: string | null
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_entries_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "schedule_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_entries_shift_template_id_fkey"
            columns: ["shift_template_id"]
            isOneToOne: false
            referencedRelation: "shift_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_entries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_periods: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          end_date: string
          has_unpublished_changes: boolean
          id: string
          notes: string | null
          published_at: string | null
          published_by: string | null
          published_version: number
          start_date: string
          status: Database["public"]["Enums"]["schedule_period_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          end_date: string
          has_unpublished_changes?: boolean
          id?: string
          notes?: string | null
          published_at?: string | null
          published_by?: string | null
          published_version?: number
          start_date: string
          status?: Database["public"]["Enums"]["schedule_period_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          end_date?: string
          has_unpublished_changes?: boolean
          id?: string
          notes?: string | null
          published_at?: string | null
          published_by?: string | null
          published_version?: number
          start_date?: string
          status?: Database["public"]["Enums"]["schedule_period_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_periods_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_periods_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_templates: {
        Row: {
          break_minutes: number
          code: string | null
          color: string | null
          created_at: string
          deleted_at: string | null
          department_id: string | null
          end_time: string
          gross_minutes: number | null
          id: string
          is_active: boolean
          is_overnight: boolean | null
          is_special: boolean
          name: string
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          break_minutes?: number
          code?: string | null
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          department_id?: string | null
          end_time: string
          gross_minutes?: never
          id?: string
          is_active?: boolean
          is_overnight?: never
          is_special?: boolean
          name: string
          start_time: string
          updated_at?: string
        }
        Update: {
          break_minutes?: number
          code?: string | null
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          department_id?: string | null
          end_time?: string
          gross_minutes?: never
          id?: string
          is_active?: boolean
          is_overnight?: never
          is_special?: boolean
          name?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_templates_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      copy_schedule_period: {
        Args: {
          p_replace?: boolean
          p_source_period_id: string
          p_target_period_id: string
        }
        Returns: Json
      }
      get_schedule_period_history: {
        Args: { p_limit?: number; p_period_id: string }
        Returns: {
          action: Database["public"]["Enums"]["audit_action"]
          actor_id: string
          actor_name: string
          changed_fields: string[]
          created_at: string
          employee_name: string
          id: number
          new_data: Json
          old_data: Json
          table_name: string
        }[]
      }
      import_schedule_entries: {
        Args: { p_mode?: string; p_rows: Json }
        Returns: Json
      }
      publish_schedule_period: { Args: { p_period_id: string }; Returns: Json }
      register_push_subscription: {
        Args: {
          p_auth: string
          p_endpoint: string
          p_p256dh: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      unregister_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
    }
    Enums: {
      absence_status: "pending" | "approved" | "rejected" | "cancelled"
      absence_type:
        | "day_off"
        | "vacation"
        | "medical_leave"
        | "absence"
        | "time_bank"
      app_role: "admin" | "manager" | "employee"
      audit_action: "insert" | "update" | "delete"
      employment_status: "active" | "on_leave" | "terminated"
      notification_type:
        | "schedule_published"
        | "schedule_changed"
        | "absence_updated"
        | "general"
      schedule_entry_type:
        | "work"
        | "day_off"
        | "bonus_day_off"
        | "vacation"
        | "medical_leave"
        | "absence"
        | "time_bank"
      schedule_period_status: "draft" | "published" | "archived"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      absence_status: ["pending", "approved", "rejected", "cancelled"],
      absence_type: [
        "day_off",
        "vacation",
        "medical_leave",
        "absence",
        "time_bank",
      ],
      app_role: ["admin", "manager", "employee"],
      audit_action: ["insert", "update", "delete"],
      employment_status: ["active", "on_leave", "terminated"],
      notification_type: [
        "schedule_published",
        "schedule_changed",
        "absence_updated",
        "general",
      ],
      schedule_entry_type: [
        "work",
        "day_off",
        "bonus_day_off",
        "vacation",
        "medical_leave",
        "absence",
        "time_bank",
      ],
      schedule_period_status: ["draft", "published", "archived"],
    },
  },
} as const
