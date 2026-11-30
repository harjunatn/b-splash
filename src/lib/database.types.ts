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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      bookings: {
        Row: {
          check_in_method: Database["public"]["Enums"]["check_in_method"] | null
          checked_in_at: string | null
          checked_in_by: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["booking_kind"]
          session_id: string
          status: Database["public"]["Enums"]["booking_status"]
          student_id: string
          updated_at: string
        }
        Insert: {
          check_in_method?:
            | Database["public"]["Enums"]["check_in_method"]
            | null
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["booking_kind"]
          session_id: string
          status?: Database["public"]["Enums"]["booking_status"]
          student_id: string
          updated_at?: string
        }
        Update: {
          check_in_method?:
            | Database["public"]["Enums"]["check_in_method"]
            | null
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["booking_kind"]
          session_id?: string
          status?: Database["public"]["Enums"]["booking_status"]
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_checked_in_by_fkey"
            columns: ["checked_in_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      coaches: {
        Row: {
          active: boolean
          created_at: string
          gender: Database["public"]["Enums"]["gender"]
          id: string
          name: string
          profile_id: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          gender: Database["public"]["Enums"]["gender"]
          id?: string
          name: string
          profile_id?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          gender?: Database["public"]["Enums"]["gender"]
          id?: string
          name?: string
          profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coaches_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          created_at: string
          end_date: string | null
          id: string
          slot_id: string
          start_date: string
          student_id: string
        }
        Insert: {
          created_at?: string
          end_date?: string | null
          id?: string
          slot_id: string
          start_date?: string
          student_id: string
        }
        Update: {
          created_at?: string
          end_date?: string | null
          id?: string
          slot_id?: string
          start_date?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          ends_on: string | null
          id: string
          image_height: number | null
          image_path: string | null
          image_width: number | null
          link_label: string | null
          link_url: string | null
          published: boolean
          show_until: string
          starts_on: string | null
          title: string
          updated_at: string
        }
        Insert: {
          body?: string
          created_at?: string
          created_by?: string | null
          ends_on?: string | null
          id?: string
          image_height?: number | null
          image_path?: string | null
          image_width?: number | null
          link_label?: string | null
          link_url?: string | null
          published?: boolean
          show_until: string
          starts_on?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          ends_on?: string | null
          id?: string
          image_height?: number | null
          image_path?: string | null
          image_width?: number | null
          link_label?: string | null
          link_url?: string | null
          published?: boolean
          show_until?: string
          starts_on?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      guardians: {
        Row: {
          created_at: string
          profile_id: string
          student_id: string
        }
        Insert: {
          created_at?: string
          profile_id: string
          student_id: string
        }
        Update: {
          created_at?: string
          profile_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guardians_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guardians_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      invite_students: {
        Row: {
          invite_id: string
          student_id: string
        }
        Insert: {
          invite_id: string
          student_id: string
        }
        Update: {
          invite_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invite_students_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "invites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invite_students_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          claimed_at: string | null
          claimed_by: string | null
          coach_id: string | null
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          recipient_name: string | null
          recipient_phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          token: string
        }
        Insert: {
          claimed_at?: string | null
          claimed_by?: string | null
          coach_id?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          recipient_name?: string | null
          recipient_phone?: string | null
          role: Database["public"]["Enums"]["user_role"]
          token?: string
        }
        Update: {
          claimed_at?: string | null
          claimed_by?: string | null
          coach_id?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          recipient_name?: string | null
          recipient_phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invites_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      packages: {
        Row: {
          active: boolean
          code: string
          created_at: string
          description: string
          id: string
          name: string
          picks_slot: boolean
          price: number
          sort_order: number
        }
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          description?: string
          id?: string
          name: string
          picks_slot?: boolean
          price: number
          sort_order?: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          description?: string
          id?: string
          name?: string
          picks_slot?: boolean
          price?: number
          sort_order?: number
        }
        Relationships: []
      }
      payments: {
        Row: {
          created_at: string
          id: string
          marked_by: string | null
          note: string | null
          paid_at: string | null
          period: string
          status: Database["public"]["Enums"]["payment_status"]
          student_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          marked_by?: string | null
          note?: string | null
          paid_at?: string | null
          period: string
          status?: Database["public"]["Enums"]["payment_status"]
          student_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          marked_by?: string | null
          note?: string | null
          paid_at?: string | null
          period?: string
          status?: Database["public"]["Enums"]["payment_status"]
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_marked_by_fkey"
            columns: ["marked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          phone: string | null
          role: Database["public"]["Enums"]["user_role"] | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          full_name?: string
          id: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          updated_at?: string
        }
        Relationships: []
      }
      registration_settings: {
        Row: {
          bank_account: string
          id: boolean
          jersey_chart_url: string | null
          notes: string
          registration_fee: number
          updated_at: string
          whatsapp_group_url: string | null
        }
        Insert: {
          bank_account?: string
          id?: boolean
          jersey_chart_url?: string | null
          notes?: string
          registration_fee?: number
          updated_at?: string
          whatsapp_group_url?: string | null
        }
        Update: {
          bank_account?: string
          id?: boolean
          jersey_chart_url?: string | null
          notes?: string
          registration_fee?: number
          updated_at?: string
          whatsapp_group_url?: string | null
        }
        Relationships: []
      }
      registrations: {
        Row: {
          age_group: string | null
          birth_date: string | null
          child_gender: Database["public"]["Enums"]["gender"]
          child_name: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          goal: string | null
          id: string
          jersey_size: string | null
          linked_existing: boolean
          note: string | null
          occupation: string | null
          package_id: string | null
          parent_address: string | null
          parent_name: string
          parent_phone: string
          payment_proof_path: string | null
          photo_path: string | null
          preferred_day_of_week: number | null
          preferred_start_time: string | null
          profile_id: string
          schedule_request: string | null
          special_needs: string | null
          status: Database["public"]["Enums"]["registration_status"]
          student_id: string | null
          water_experience: string | null
        }
        Insert: {
          age_group?: string | null
          birth_date?: string | null
          child_gender: Database["public"]["Enums"]["gender"]
          child_name: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          goal?: string | null
          id?: string
          jersey_size?: string | null
          linked_existing?: boolean
          note?: string | null
          occupation?: string | null
          package_id?: string | null
          parent_address?: string | null
          parent_name: string
          parent_phone: string
          payment_proof_path?: string | null
          photo_path?: string | null
          preferred_day_of_week?: number | null
          preferred_start_time?: string | null
          profile_id: string
          schedule_request?: string | null
          special_needs?: string | null
          status?: Database["public"]["Enums"]["registration_status"]
          student_id?: string | null
          water_experience?: string | null
        }
        Update: {
          age_group?: string | null
          birth_date?: string | null
          child_gender?: Database["public"]["Enums"]["gender"]
          child_name?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          goal?: string | null
          id?: string
          jersey_size?: string | null
          linked_existing?: boolean
          note?: string | null
          occupation?: string | null
          package_id?: string | null
          parent_address?: string | null
          parent_name?: string
          parent_phone?: string
          payment_proof_path?: string | null
          photo_path?: string | null
          preferred_day_of_week?: number | null
          preferred_start_time?: string | null
          profile_id?: string
          schedule_request?: string | null
          special_needs?: string | null
          status?: Database["public"]["Enums"]["registration_status"]
          student_id?: string | null
          water_experience?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registrations_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      reschedule_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          from_booking_id: string
          id: string
          note: string | null
          requested_by: string | null
          status: Database["public"]["Enums"]["reschedule_status"]
          to_booking_id: string | null
          to_session_id: string
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          from_booking_id: string
          id?: string
          note?: string | null
          requested_by?: string | null
          status?: Database["public"]["Enums"]["reschedule_status"]
          to_booking_id?: string | null
          to_session_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          from_booking_id?: string
          id?: string
          note?: string | null
          requested_by?: string | null
          status?: Database["public"]["Enums"]["reschedule_status"]
          to_booking_id?: string | null
          to_session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reschedule_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reschedule_requests_from_booking_id_fkey"
            columns: ["from_booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reschedule_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reschedule_requests_to_booking_id_fkey"
            columns: ["to_booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reschedule_requests_to_session_id_fkey"
            columns: ["to_session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          capacity: number
          coach_id: string
          created_at: string
          duration_min: number
          id: string
          session_date: string
          slot_id: string | null
          start_time: string
          status: Database["public"]["Enums"]["session_status"]
        }
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          capacity?: number
          coach_id: string
          created_at?: string
          duration_min?: number
          id?: string
          session_date: string
          slot_id?: string | null
          start_time: string
          status?: Database["public"]["Enums"]["session_status"]
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          capacity?: number
          coach_id?: string
          created_at?: string
          duration_min?: number
          id?: string
          session_date?: string
          slot_id?: string | null
          start_time?: string
          status?: Database["public"]["Enums"]["session_status"]
        }
        Relationships: [
          {
            foreignKeyName: "sessions_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "slots"
            referencedColumns: ["id"]
          },
        ]
      }
      slots: {
        Row: {
          active: boolean
          capacity: number
          coach_id: string
          created_at: string
          day_of_week: number
          duration_min: number
          id: string
          start_time: string
        }
        Insert: {
          active?: boolean
          capacity?: number
          coach_id: string
          created_at?: string
          day_of_week: number
          duration_min?: number
          id?: string
          start_time: string
        }
        Update: {
          active?: boolean
          capacity?: number
          coach_id?: string
          created_at?: string
          day_of_week?: number
          duration_min?: number
          id?: string
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "slots_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          active: boolean
          created_at: string
          gender: Database["public"]["Enums"]["gender"]
          id: string
          name: string
          package_id: string | null
          qr_token: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          gender: Database["public"]["Enums"]["gender"]
          id?: string
          name: string
          package_id?: string | null
          qr_token?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          gender?: Database["public"]["Enums"]["gender"]
          id?: string
          name?: string
          package_id?: string | null
          qr_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      approve_registration: {
        Args: {
          p_mark_paid?: boolean
          p_registration_id: string
          p_slot_id?: string
          p_start_date?: string
        }
        Returns: string
      }
      attendance_recap: {
        Args: { p_from: string; p_to: string }
        Returns: {
          attended: number
          missed: number
          student_id: string
          student_name: string
          unmarked: number
        }[]
      }
      cancel_session: {
        Args: { p_reason: string; p_session_id: string }
        Returns: number
      }
      check_in: {
        Args: { p_qr_token: string; p_session_id: string }
        Returns: {
          booking_id: string
          other_coach_name: string
          other_start_time: string
          result: string
          student_name: string
        }[]
      }
      check_in_manual: { Args: { p_booking_id: string }; Returns: undefined }
      claim_invite: {
        Args: { p_token: string }
        Returns: Database["public"]["Enums"]["user_role"]
      }
      decide_reschedule: {
        Args: { p_approve: boolean; p_note?: string; p_request_id: string }
        Returns: undefined
      }
      invite_preview: {
        Args: { p_token: string }
        Returns: {
          claimed_by_me: boolean
          coach_name: string
          recipient_name: string
          role: Database["public"]["Enums"]["user_role"]
          status: string
          student_names: string[]
        }[]
      }
      link_registration: {
        Args: { p_registration_id: string; p_student_id: string }
        Returns: undefined
      }
      refresh_schedule: {
        Args: never
        Returns: {
          bookings_created: number
          bookings_removed: number
          sessions_created: number
        }[]
      }
      regenerate_qr_token: {
        Args: { p_student_id: string }
        Returns: undefined
      }
      reject_registration: {
        Args: { p_note?: string; p_registration_id: string }
        Returns: undefined
      }
      request_reschedule: {
        Args: { p_booking_id: string; p_target_session_id: string }
        Returns: string
      }
      reschedule_options: {
        Args: { p_booking_id: string }
        Returns: {
          coach_gender: Database["public"]["Enums"]["gender"]
          coach_name: string
          seats_left: number
          session_date: string
          session_id: string
          start_time: string
        }[]
      }
      set_student_slot: {
        Args: { p_slot_id: string; p_student_id: string }
        Returns: undefined
      }
      slot_availability: {
        Args: never
        Returns: {
          coach_gender: Database["public"]["Enums"]["gender"]
          coach_name: string
          day_of_week: number
          seats_left: number
          slot_id: string
          start_time: string
        }[]
      }
      submit_registration: {
        Args: {
          p_age_group: string
          p_birth_date?: string
          p_child_gender: Database["public"]["Enums"]["gender"]
          p_child_name: string
          p_goal?: string
          p_jersey_size?: string
          p_note?: string
          p_occupation: string
          p_package_id: string
          p_parent_address: string
          p_parent_name: string
          p_parent_phone: string
          p_payment_proof_path: string
          p_photo_path: string
          p_preferred_day?: number
          p_preferred_time?: string
          p_schedule_request?: string
          p_special_needs?: string
          p_water_experience?: string
        }
        Returns: string
      }
      undo_check_in: { Args: { p_booking_id: string }; Returns: undefined }
      withdraw_registration: {
        Args: { p_registration_id: string }
        Returns: undefined
      }
      withdraw_reschedule: {
        Args: { p_request_id: string }
        Returns: undefined
      }
    }
    Enums: {
      booking_kind: "regular" | "makeup"
      booking_status:
        | "booked"
        | "pending"
        | "attended"
        | "missed"
        | "moved"
        | "cancelled"
      check_in_method: "qr" | "manual"
      gender: "male" | "female"
      payment_status: "paid" | "unpaid"
      registration_status: "pending" | "approved" | "rejected" | "withdrawn"
      reschedule_status:
        | "pending"
        | "approved"
        | "rejected"
        | "expired"
        | "withdrawn"
      session_status: "scheduled" | "cancelled"
      user_role: "admin" | "coach" | "parent"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      booking_kind: ["regular", "makeup"],
      booking_status: [
        "booked",
        "pending",
        "attended",
        "missed",
        "moved",
        "cancelled",
      ],
      check_in_method: ["qr", "manual"],
      gender: ["male", "female"],
      payment_status: ["paid", "unpaid"],
      registration_status: ["pending", "approved", "rejected", "withdrawn"],
      reschedule_status: [
        "pending",
        "approved",
        "rejected",
        "expired",
        "withdrawn",
      ],
      session_status: ["scheduled", "cancelled"],
      user_role: ["admin", "coach", "parent"],
    },
  },
} as const
