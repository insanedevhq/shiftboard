export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      activity: {
        Row: {
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: number
          kind: string
          shift_id: string | null
          team_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          kind: string
          shift_id?: string | null
          team_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          kind?: string
          shift_id?: string | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'activity_actor_id_fkey'
            columns: ['actor_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'activity_shift_id_fkey'
            columns: ['shift_id']
            isOneToOne: false
            referencedRelation: 'shifts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'activity_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          role: Database['public']['Enums']['team_role']
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role?: Database['public']['Enums']['team_role']
          team_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: Database['public']['Enums']['team_role']
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'memberships_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'memberships_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
        }
        Relationships: []
      }
      reschedule_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          new_ends_at: string
          new_starts_at: string
          reason: string | null
          requested_by: string
          shift_id: string
          status: Database['public']['Enums']['request_status']
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          new_ends_at: string
          new_starts_at: string
          reason?: string | null
          requested_by?: string
          shift_id: string
          status?: Database['public']['Enums']['request_status']
          team_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          new_ends_at?: string
          new_starts_at?: string
          reason?: string | null
          requested_by?: string
          shift_id?: string
          status?: Database['public']['Enums']['request_status']
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'reschedule_requests_requested_by_fkey'
            columns: ['requested_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'reschedule_requests_shift_id_fkey'
            columns: ['shift_id']
            isOneToOne: false
            referencedRelation: 'shifts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'reschedule_requests_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
        ]
      }
      shifts: {
        Row: {
          assignee_id: string | null
          created_at: string
          created_by: string
          ends_at: string
          id: string
          note: string | null
          starts_at: string
          team_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          created_at?: string
          created_by?: string
          ends_at: string
          id?: string
          note?: string | null
          starts_at: string
          team_id: string
          title: string
        }
        Update: {
          assignee_id?: string | null
          created_at?: string
          created_by?: string
          ends_at?: string
          id?: string
          note?: string | null
          starts_at?: string
          team_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: 'shifts_assignee_id_fkey'
            columns: ['assignee_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'shifts_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
        ]
      }
      teams: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          name: string
          timezone?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          timezone?: string
        }
        Relationships: []
      }
      waitlist: {
        Row: {
          created_at: string
          shift_id: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          shift_id: string
          team_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          shift_id?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'waitlist_shift_id_fkey'
            columns: ['shift_id']
            isOneToOne: false
            referencedRelation: 'shifts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'waitlist_team_id_fkey'
            columns: ['team_id']
            isOneToOne: false
            referencedRelation: 'teams'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'waitlist_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_member_by_email: {
        Args: { p_email: string; p_role?: Database['public']['Enums']['team_role']; p_team: string }
        Returns: {
          created_at: string
          role: Database['public']['Enums']['team_role']
          team_id: string
          user_id: string
        }
        SetofOptions: {
          from: '*'
          to: 'memberships'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cancel_request: {
        Args: { p_request: string }
        Returns: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          new_ends_at: string
          new_starts_at: string
          reason: string | null
          requested_by: string
          shift_id: string
          status: Database['public']['Enums']['request_status']
          team_id: string
        }
        SetofOptions: {
          from: '*'
          to: 'reschedule_requests'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_shift: {
        Args: { p_shift: string }
        Returns: {
          assignee_id: string | null
          created_at: string
          created_by: string
          ends_at: string
          id: string
          note: string | null
          starts_at: string
          team_id: string
          title: string
        }
        SetofOptions: {
          from: '*'
          to: 'shifts'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decide_request: {
        Args: { p_approve: boolean; p_request: string }
        Returns: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          new_ends_at: string
          new_starts_at: string
          reason: string | null
          requested_by: string
          shift_id: string
          status: Database['public']['Enums']['request_status']
          team_id: string
        }
        SetofOptions: {
          from: '*'
          to: 'reschedule_requests'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_manager: { Args: { p_team: string }; Returns: boolean }
      is_member: { Args: { p_team: string }; Returns: boolean }
      my_role: { Args: { p_team: string }; Returns: Database['public']['Enums']['team_role'] }
      release_shift: {
        Args: { p_shift: string }
        Returns: {
          assignee_id: string | null
          created_at: string
          created_by: string
          ends_at: string
          id: string
          note: string | null
          starts_at: string
          team_id: string
          title: string
        }
        SetofOptions: {
          from: '*'
          to: 'shifts'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reset_demo: { Args: Record<PropertyKey, never>; Returns: string }
      shares_team_with: { Args: { p_user: string }; Returns: boolean }
    }
    Enums: {
      request_status: 'pending' | 'approved' | 'rejected' | 'cancelled'
      team_role: 'owner' | 'manager' | 'worker'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      request_status: ['pending', 'approved', 'rejected', 'cancelled'],
      team_role: ['owner', 'manager', 'worker'],
    },
  },
} as const
