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
      members: {
        Row: {
          accuracy_m: number | null
          color: string
          created_at: string
          device_id: string
          heading: number | null
          hide_speed: boolean
          id: string
          is_driving: boolean
          last_update: string
          lat: number | null
          lng: number | null
          nickname: string
          room_id: string
          speed_kmh: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accuracy_m?: number | null
          color: string
          created_at?: string
          device_id: string
          heading?: number | null
          hide_speed?: boolean
          id?: string
          is_driving?: boolean
          last_update?: string
          lat?: number | null
          lng?: number | null
          nickname: string
          room_id: string
          speed_kmh?: number | null
          user_id?: string | null
        }
        Update: {
          accuracy_m?: number | null
          color?: string
          created_at?: string
          device_id?: string
          heading?: number | null
          hide_speed?: boolean
          id?: string
          is_driving?: boolean
          last_update?: string
          lat?: number | null
          lng?: number | null
          nickname?: string
          room_id?: string
          speed_kmh?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_bans: {
        Row: {
          created_at: string
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          room_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_bans_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_messages: {
        Row: {
          audio_duration_s: number | null
          audio_path: string | null
          body: string
          created_at: string
          id: string
          message_type: string
          nickname: string
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          audio_duration_s?: number | null
          audio_path?: string | null
          body: string
          created_at?: string
          id?: string
          message_type?: string
          nickname: string
          room_id: string
          user_id?: string
        }
        Update: {
          audio_duration_s?: number | null
          audio_path?: string | null
          body?: string
          created_at?: string
          id?: string
          message_type?: string
          nickname?: string
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          dest_label: string | null
          dest_lat: number | null
          dest_lng: number | null
          dest_set_by: string | null
          dest_updated_at: string | null
          id: string
          route_change_kind: string | null
          route_changed_by: string | null
          route_changed_by_name: string | null
          route_locked: boolean
          waypoints: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          dest_label?: string | null
          dest_lat?: number | null
          dest_lng?: number | null
          dest_set_by?: string | null
          dest_updated_at?: string | null
          id?: string
          route_change_kind?: string | null
          route_changed_by?: string | null
          route_changed_by_name?: string | null
          route_locked?: boolean
          waypoints?: NonNullable<Json>
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          dest_label?: string | null
          dest_lat?: number | null
          dest_lng?: number | null
          dest_set_by?: string | null
          dest_updated_at?: string | null
          id?: string
          route_change_kind?: string | null
          route_changed_by?: string | null
          route_changed_by_name?: string | null
          route_locked?: boolean
          waypoints?: NonNullable<Json>
        }
        Relationships: []
      }
      trip_points: {
        Row: {
          id: number
          lat: number
          lng: number
          recorded_at: string
          speed_kmh: number | null
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          lat: number
          lng: number
          recorded_at?: string
          speed_kmh?: number | null
          trip_id: string
        }
        Update: {
          id?: number
          lat?: number
          lng?: number
          recorded_at?: string
          speed_kmh?: number | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_points_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          avg_speed_kmh: number
          device_id: string
          distance_m: number
          duration_s: number
          ended_at: string | null
          id: string
          max_speed_kmh: number
          nickname: string
          room_id: string | null
          started_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          avg_speed_kmh?: number
          device_id: string
          distance_m?: number
          duration_s?: number
          ended_at?: string | null
          id?: string
          max_speed_kmh?: number
          nickname: string
          room_id?: string | null
          started_at?: string
          user_id?: string | null
        }
        Update: {
          avg_speed_kmh?: number
          device_id?: string
          distance_m?: number
          duration_s?: number
          ended_at?: string | null
          id?: string
          max_speed_kmh?: number
          nickname?: string
          room_id?: string | null
          started_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trips_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cleanup_stale_members: { Args: { _room_id: string }; Returns: undefined }
      is_banned: { Args: { _room_id: string }; Returns: boolean }
      join_room: {
        Args: {
          _code: string
          _color: string
          _device_id: string
          _nickname: string
        }
        Returns: {
          member_id: string
          room_id: string
        }[]
      }
      remove_room_member: { Args: { _member_id: string }; Returns: undefined }
      room_exists: { Args: { _code: string }; Returns: boolean }
      user_room_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      weekly_leaderboard: {
        Args: { _room_id: string }
        Returns: {
          distance_m: number
          max_speed_kmh: number
          nickname: string
          trips: number
        }[]
      }
      weekly_shared_rides: {
        Args: { _room_id: string; _weeks?: number }
        Returns: {
          avg_live_members: number
          max_live_members: number
          shared_rides: number
          week_start: string
        }[]
      }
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
