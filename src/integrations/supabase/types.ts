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
      digests: {
        Row: {
          attempts: number
          error: string | null
          id: string
          kind: string
          lease_owner: string | null
          message_chunks: string[]
          processing_until: string | null
          profile_id: string
          report_date: string
          report_text: string
          requested_at: string
          sent_at: string | null
          status: string
          telegram_message_ids: number[]
          telegram_update_id: number | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          error?: string | null
          id?: string
          kind: string
          lease_owner?: string | null
          message_chunks?: string[]
          processing_until?: string | null
          profile_id: string
          report_date: string
          report_text?: string
          requested_at?: string
          sent_at?: string | null
          status?: string
          telegram_message_ids?: number[]
          telegram_update_id?: number | null
        }
        Update: {
          attempts?: number
          error?: string | null
          id?: string
          kind?: string
          lease_owner?: string | null
          message_chunks?: string[]
          processing_until?: string | null
          profile_id?: string
          report_date?: string
          report_text?: string
          requested_at?: string
          sent_at?: string | null
          status?: string
          telegram_message_ids?: number[]
          telegram_update_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "digests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          created_at: string
          id: string
          is_demo: boolean
          name: string
          position: number
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_demo?: boolean
          name: string
          position?: number
          role?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_demo?: boolean
          name?: string
          position?: number
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          is_demo: boolean
          letter_id: string | null
          payload: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          is_demo?: boolean
          letter_id?: string | null
          payload?: NonNullable<Json>
          user_id: string
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          is_demo?: boolean
          letter_id?: string | null
          payload?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_letter_id_fkey"
            columns: ["letter_id"]
            isOneToOne: false
            referencedRelation: "letters"
            referencedColumns: ["id"]
          },
        ]
      }
      guide_views: {
        Row: {
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          seen_at?: string
          user_id?: string
        }
        Update: {
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guide_views_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      letter_change_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: string
          is_demo: boolean
          kind: string
          letter_id: string
          new_value: string | null
          old_value: string | null
          subject: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          is_demo?: boolean
          kind: string
          letter_id: string
          new_value?: string | null
          old_value?: string | null
          subject: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          is_demo?: boolean
          kind?: string
          letter_id?: string
          new_value?: string | null
          old_value?: string | null
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "letter_change_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      letter_status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          from_status: string | null
          id: string
          is_initial: boolean
          letter_id: string
          to_status: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          from_status?: string | null
          id?: string
          is_initial?: boolean
          letter_id: string
          to_status: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          from_status?: string | null
          id?: string
          is_initial?: boolean
          letter_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "letter_status_history_letter_id_fkey"
            columns: ["letter_id"]
            isOneToOne: false
            referencedRelation: "letters"
            referencedColumns: ["id"]
          },
        ]
      }
      letters: {
        Row: {
          assignee_id: string | null
          comment: string
          created_at: string
          id: string
          initial_assignee_id: string | null
          is_demo: boolean
          launch_date: string | null
          project_id: string | null
          status: string
          subject: string
          suggested_assignee_id: string | null
          updated_at: string
          vlast_rf: boolean | null
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          comment?: string
          created_at?: string
          id?: string
          initial_assignee_id?: string | null
          is_demo?: boolean
          launch_date?: string | null
          project_id?: string | null
          status?: string
          subject: string
          suggested_assignee_id?: string | null
          updated_at?: string
          vlast_rf?: boolean | null
        }
        Update: {
          assignee_id?: string | null
          comment?: string
          created_at?: string
          id?: string
          initial_assignee_id?: string | null
          is_demo?: boolean
          launch_date?: string | null
          project_id?: string | null
          status?: string
          subject?: string
          suggested_assignee_id?: string | null
          updated_at?: string
          vlast_rf?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "letters_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "letters_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "metrics_employee_load"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "letters_initial_assignee_id_fkey"
            columns: ["initial_assignee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "letters_initial_assignee_id_fkey"
            columns: ["initial_assignee_id"]
            isOneToOne: false
            referencedRelation: "metrics_employee_load"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "letters_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "letters_status_fkey"
            columns: ["status"]
            isOneToOne: false
            referencedRelation: "status_weights"
            referencedColumns: ["status"]
          },
          {
            foreignKeyName: "letters_suggested_assignee_id_fkey"
            columns: ["suggested_assignee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "letters_suggested_assignee_id_fkey"
            columns: ["suggested_assignee_id"]
            isOneToOne: false
            referencedRelation: "metrics_employee_load"
            referencedColumns: ["employee_id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          employee_id: string | null
          id: string
          telegram_chat_id: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string
          employee_id?: string | null
          id: string
          telegram_chat_id?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          employee_id?: string | null
          id?: string
          telegram_chat_id?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "metrics_employee_load"
            referencedColumns: ["employee_id"]
          },
        ]
      }
      projects: {
        Row: {
          city: string
          created_at: string
          date_from: string | null
          date_to: string | null
          id: string
          is_demo: boolean
          name: string
          short_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string
          created_at?: string
          date_from?: string | null
          date_to?: string | null
          id?: string
          is_demo?: boolean
          name: string
          short_name?: string
          updated_at?: string
        }
        Update: {
          city?: string
          created_at?: string
          date_from?: string | null
          date_to?: string | null
          id?: string
          is_demo?: boolean
          name?: string
          short_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      status_weights: {
        Row: {
          created_at: string
          position: number
          status: string
          updated_at: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          position?: number
          status: string
          updated_at?: string
          weight: number
        }
        Update: {
          created_at?: string
          position?: number
          status?: string
          updated_at?: string
          weight?: number
        }
        Relationships: []
      }
      telegram_link_codes: {
        Row: {
          code_hash: string
          created_at: string
          expires_at: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          created_at?: string
          expires_at: string
          profile_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          expires_at?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_link_codes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_updates: {
        Row: {
          completed: boolean
          created_at: string
          processing_until: string
          update_id: number
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          processing_until?: string
          update_id: number
        }
        Update: {
          completed?: boolean
          created_at?: string
          processing_until?: string
          update_id?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vacations: {
        Row: {
          created_at: string
          date_from: string
          date_to: string
          employee_id: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_from: string
          date_to: string
          employee_id: string
          id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_from?: string
          date_to?: string
          employee_id?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vacations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vacations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "metrics_employee_load"
            referencedColumns: ["employee_id"]
          },
        ]
      }
    }
    Views: {
      metrics_acceptance: {
        Row: {
          accepted: number | null
          include_demo: boolean | null
          total: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      metrics_assign_time: {
        Row: {
          events: number | null
          include_demo: boolean | null
          median_minutes: number | null
          total_minutes: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      metrics_employee_load: {
        Row: {
          employee_id: string | null
          include_demo: boolean | null
          letters: number | null
          load: number | null
          name: string | null
          position: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      metrics_flow: {
        Row: {
          in_work: number | null
          include_demo: boolean | null
          new_7d: number | null
          total: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      metrics_load_spread: {
        Row: {
          employees: number | null
          include_demo: boolean | null
          max_load: number | null
          min_load: number | null
          spread: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      metrics_prep_duration: {
        Row: {
          avg_days: number | null
          include_demo: boolean | null
          letters: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      metrics_status_time: {
        Row: {
          avg_days: number | null
          include_demo: boolean | null
          position: number | null
          segments: number | null
          status: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      claim_digest: {
        Args: { _id: string }
        Returns: {
          attempts: number
          error: string | null
          id: string
          kind: string
          lease_owner: string | null
          message_chunks: string[]
          processing_until: string | null
          profile_id: string
          report_date: string
          report_text: string
          requested_at: string
          sent_at: string | null
          status: string
          telegram_message_ids: number[]
          telegram_update_id: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "digests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_telegram_update: { Args: { _id: number }; Returns: boolean }
      consume_telegram_link: {
        Args: { _chat_id: number; _hash: string }
        Returns: string
      }
      ensure_daily_digest: {
        Args: { _date: string; _profile: string }
        Returns: {
          attempts: number
          error: string | null
          id: string
          kind: string
          lease_owner: string | null
          message_chunks: string[]
          processing_until: string | null
          profile_id: string
          report_date: string
          report_text: string
          requested_at: string
          sent_at: string | null
          status: string
          telegram_message_ids: number[]
          telegram_update_id: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "digests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
    }
    Enums: {
      app_role: "manager" | "employee" | "none" | "tester"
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
      app_role: ["manager", "employee", "none", "tester"],
    },
  },
} as const
