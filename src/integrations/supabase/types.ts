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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      recurring_expenses: {
        Row: {
          id: string
          user_id: string
          ledger_id: string
          name: string
          amount: number
          currency: string
          category_id: string
          payment_method_id: string
          frequency_months: number
          start_date: string
          next_date: string
          enabled: boolean
          last_error: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          ledger_id: string
          name: string
          amount: number
          currency: string
          category_id: string
          payment_method_id: string
          frequency_months: number
          start_date: string
          enabled?: boolean
        }
        Update: { enabled?: boolean }
        Relationships: []
      }
      category_budgets: {
        Row: { user_id: string; ledger_id: string; category_id: string; month_start: string; amount_cents: number }
        Insert: { user_id?: string; ledger_id: string; category_id: string; month_start: string; amount_cents: number }
        Update: { amount_cents?: number }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      ledgers: {
        Row: {
          base_currency: string
          default_exchange_rate_to_twd: number | null
          created_at: string
          end_date: string | null
          id: string
          is_default: boolean
          name: string
          start_date: string | null
          timezone: string
          type: string
          user_id: string
        }
        Insert: {
          base_currency?: string
          default_exchange_rate_to_twd?: number | null
          created_at?: string
          end_date?: string | null
          id?: string
          is_default?: boolean
          name: string
          start_date?: string | null
          timezone?: string
          type?: string
          user_id?: string
        }
        Update: {
          base_currency?: string
          default_exchange_rate_to_twd?: number | null
          created_at?: string
          end_date?: string | null
          id?: string
          is_default?: boolean
          name?: string
          start_date?: string | null
          timezone?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      payment_methods: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount_twd: number | null
          category_id: string
          created_at: string
          description: string
          exchange_rate_to_twd: number | null
          id: string
          ledger_id: string
          notes: string | null
          occurred_at: string
          original_amount: number
          original_currency: string
          payment_method_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_twd: number | null
          category_id: string
          created_at?: string
          description: string
          exchange_rate_to_twd?: number | null
          id?: string
          ledger_id: string
          notes?: string | null
          occurred_at: string
          original_amount: number
          original_currency?: string
          payment_method_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount_twd?: number | null
          category_id?: string
          created_at?: string
          description?: string
          exchange_rate_to_twd?: number | null
          id?: string
          ledger_id?: string
          notes?: string | null
          occurred_at?: string
          original_amount?: number
          original_currency?: string
          payment_method_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_category_owner_fk"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_ledger_owner_fk"
            columns: ["ledger_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ledgers"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_payment_owner_fk"
            columns: ["payment_method_id", "user_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      ledger_total: { Args: { p_ledger: string }; Returns: Json }
      ensure_my_defaults: { Args: never; Returns: undefined }
      ledger_report: {
        Args: { p_from: string; p_ledger: string; p_to: string }
        Returns: Json
      }
      provision_user_defaults: { Args: { _uid: string }; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const


