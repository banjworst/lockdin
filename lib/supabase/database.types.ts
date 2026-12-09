
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "blocks": {
                  Row: {
                    "blocked_id": string,"blocker_id": string,"created_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_id": string,"blocker_id": string,"created_at"?: string
                  }
                  Update: {
                    "blocked_id"?: string,"blocker_id"?: string,"created_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocks_blocked_id_fkey"
      columns: ["blocked_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "blocks_blocker_id_fkey"
      columns: ["blocker_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"connections": {
                  Row: {
                    "addressee_id": string,"created_at": string,"id": string,"requester_id": string,"responded_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "addressee_id": string,"created_at"?: string,"id"?: string,"requester_id"?: string,"responded_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "addressee_id"?: string,"created_at"?: string,"id"?: string,"requester_id"?: string,"responded_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "connections_addressee_id_fkey"
      columns: ["addressee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "connections_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"goal_groups": {
                  Row: {
                    "created_at": string,"goal_id": string,"group_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"goal_id": string,"group_id": string
                  }
                  Update: {
                    "created_at"?: string,"goal_id"?: string,"group_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goal_groups_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goal_groups_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "created_at": string,"deadline": string | null,"group_id": string | null,"id": string,"target_hours": number | null,"title": string,"updated_at": string,"user_id": string | null,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deadline"?: string | null,"group_id"?: string | null,"id"?: string,"target_hours"?: number | null,"title": string,"updated_at"?: string,"user_id"?: string | null,"visibility"?: string
                  }
                  Update: {
                    "created_at"?: string,"deadline"?: string | null,"group_id"?: string | null,"id"?: string,"target_hours"?: number | null,"title"?: string,"updated_at"?: string,"user_id"?: string | null,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goals_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goals_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"group_invite_links": {
                  Row: {
                    "created_at": string,"created_by": string,"expires_at": string,"group_id": string,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"expires_at": string,"group_id": string,"token": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"expires_at"?: string,"group_id"?: string,"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_invite_links_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_invite_links_group_id_fkey"
      columns: ["group_id"]
isOneToOne: true
      referencedRelation: "groups"
      referencedColumns: ["id"]
    }
                  ]
                },"group_invites": {
                  Row: {
                    "created_at": string,"group_id": string,"id": string,"invitee_id": string,"inviter_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"group_id": string,"id"?: string,"invitee_id": string,"inviter_id": string
                  }
                  Update: {
                    "created_at"?: string,"group_id"?: string,"id"?: string,"invitee_id"?: string,"inviter_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_invites_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_invites_invitee_id_fkey"
      columns: ["invitee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_invites_inviter_id_fkey"
      columns: ["inviter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"group_members": {
                  Row: {
                    "admin_handoff_at": string | null,"admin_handoff_from_name": string | null,"group_id": string,"joined_at": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_handoff_at"?: string | null,"admin_handoff_from_name"?: string | null,"group_id": string,"joined_at"?: string,"role"?: string,"user_id": string
                  }
                  Update: {
                    "admin_handoff_at"?: string | null,"admin_handoff_from_name"?: string | null,"group_id"?: string,"joined_at"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_members_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"groups": {
                  Row: {
                    "created_at": string,"description": string,"goal_mode": string,"id": string,"name": string,"owner_id": string | null,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"goal_mode"?: string,"id"?: string,"name": string,"owner_id"?: string | null,"timezone": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"goal_mode"?: string,"id"?: string,"name"?: string,"owner_id"?: string | null,"timezone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "groups_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_mutes": {
                  Row: {
                    "created_at": string,"muted_user_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"muted_user_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"muted_user_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_mutes_muted_user_id_fkey"
      columns: ["muted_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_mutes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_settings": {
                  Row: {
                    "cheers": boolean,"friend_live": boolean,"quiet_end": number,"quiet_start": number,"streak_reminder": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cheers"?: boolean,"friend_live"?: boolean,"quiet_end"?: number,"quiet_start"?: number,"streak_reminder"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "cheers"?: boolean,"friend_live"?: boolean,"quiet_end"?: number,"quiet_start"?: number,"streak_reminder"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_settings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"display_name": string,"id": string,"timezone": string,"updated_at": string,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name": string,"id": string,"timezone": string,"updated_at"?: string,"username": string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"timezone"?: string,"updated_at"?: string,"username"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"user_id"?: string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rate_limits": {
                  Row: {
                    "action": string,"count": number,"user_id": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"count"?: number,"user_id": string,"window_start": string
                  }
                  Update: {
                    "action"?: string,"count"?: number,"user_id"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reactions": {
                  Row: {
                    "created_at": string,"kind": string,"session_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"kind": string,"session_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"kind"?: string,"session_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reactions_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reports": {
                  Row: {
                    "created_at": string,"details": string | null,"id": string,"reason": string,"reported_user_id": string | null,"reporter_id": string | null,"resolved_at": string | null,"session_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details"?: string | null,"id"?: string,"reason": string,"reported_user_id"?: string | null,"reporter_id"?: string | null,"resolved_at"?: string | null,"session_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"details"?: string | null,"id"?: string,"reason"?: string,"reported_user_id"?: string | null,"reporter_id"?: string | null,"resolved_at"?: string | null,"session_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_reported_user_id_fkey"
      columns: ["reported_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"resting_periods": {
                  Row: {
                    "ended_at": string | null,"id": string,"started_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ended_at"?: string | null,"id"?: string,"started_at"?: string,"user_id": string
                  }
                  Update: {
                    "ended_at"?: string | null,"id"?: string,"started_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "resting_periods_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"session_stretches": {
                  Row: {
                    "ended_at": string,"goal_id": string,"id": string,"session_id": string,"started_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ended_at": string,"goal_id": string,"id"?: string,"session_id": string,"started_at": string,"user_id": string
                  }
                  Update: {
                    "ended_at"?: string,"goal_id"?: string,"id"?: string,"session_id"?: string,"started_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_stretches_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_stretches_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_stretches_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sessions": {
                  Row: {
                    "duration_seconds": number,"end_reason": string | null,"ended_at": string | null,"goal_id": string,"id": string,"paused_at": string | null,"photo_path": string | null,"running_since": string | null,"started_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "duration_seconds"?: number,"end_reason"?: string | null,"ended_at"?: string | null,"goal_id": string,"id"?: string,"paused_at"?: string | null,"photo_path"?: string | null,"running_since"?: string | null,"started_at"?: string,"user_id": string
                  }
                  Update: {
                    "duration_seconds"?: number,"end_reason"?: string | null,"ended_at"?: string | null,"goal_id"?: string,"id"?: string,"paused_at"?: string | null,"photo_path"?: string | null,"running_since"?: string | null,"started_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sessions_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sessions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_statuses": {
                  Row: {
                    "state": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "state"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "state"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_statuses_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"weekly_targets": {
                  Row: {
                    "target_hours": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "target_hours": number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "target_hours"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "weekly_targets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "goal_progress": {
                  Row: {
                    "goal_id": string,"logged_seconds": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "sessions_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "accept_group_invite":
{ Args: { "p_invite_id": string }; Returns: string
                           },
"activity_feed":
{ Args: { "p_before_ended_at"?: string,"p_before_id"?: string,"p_group_id"?: string,"p_limit"?: number }; Returns: {
              "display_name": string,"duration_seconds": number,"ended_at": string,"goal_id": string,"goal_title": string,"group_name": string,"photo_path": string,"session_id": string,"started_at": string,"user_id": string,"username": string
            }[]
                           },
"block_user":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"delete_own_account":
{ Args: { "p_username": string }; Returns: undefined
                           },
"dismiss_admin_handoff_notice":
{ Args: { "p_group_id": string }; Returns: undefined
                           },
"end_session":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"group_leaderboard":
{ Args: { "p_goal_id"?: string,"p_group_id": string,"p_weeks_ago"?: number }; Returns: {
              "display_name": string,"rank": number,"running_from": string,"running_until": string,"total_seconds": number,"user_id": string,"username": string,"week_first_day": string,"week_last_day": string,"weeks_of_history": number
            }[]
                           },
"group_pending_invites":
{ Args: { "p_group_id": string }; Returns: {
              "created_at": string,"invite_id": string,"username": string
            }[]
                           },
"group_session_history":
{ Args: { "p_before_id"?: string,"p_before_started_at"?: string,"p_group_id": string,"p_limit"?: number }; Returns: {
              "display_name": string,"duration_seconds": number,"end_reason": string,"ended_at": string,"goal_id": string,"goal_title": string,"session_id": string,"started_at": string,"user_id": string,"username": string
            }[]
                           },
"invite_to_group":
{ Args: { "p_group_id": string,"p_username": string }; Returns: string
                           },
"join_group_with_link":
{ Args: { "p_token": string }; Returns: string
                           },
"my_common_goals":
{ Args: Record<PropertyKey, never>; Returns: {
              "goal_id": string,"group_name": string,"title": string
            }[]
                           },
"my_connections":
{ Args: Record<PropertyKey, never>; Returns: {
              "connection_id": string,"created_at": string,"direction": string,"display_name": string,"status": string,"user_id": string,"username": string
            }[]
                           },
"my_group_invites":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"group_id": string,"group_name": string,"invite_id": string,"inviter_display_name": string,"member_count": number
            }[]
                           },
"my_status_people":
{ Args: Record<PropertyKey, never>; Returns: {
              "display_name": string,"user_id": string,"username": string
            }[]
                           },
"my_streak_days":
{ Args: Record<PropertyKey, never>; Returns: {
              "day": string,"kind": string
            }[]
                           },
"my_weekly_totals":
{ Args: { "p_weeks_ago"?: number }; Returns: {
              "goal_id": string,"goal_title": string,"group_name": string,"running_from": string,"running_until": string,"total_seconds": number
            }[]
                           },
"preview_group_invite_link":
{ Args: { "p_token": string }; Returns: {
              "group_id": string,"group_name": string,"is_expired": boolean,"is_member": boolean,"member_count": number
            }[]
                           },
"report_user":
{ Args: { "p_details"?: string,"p_reason": string,"p_session_id"?: string,"p_user_id": string }; Returns: undefined
                           },
"reset_group_invite_link":
{ Args: { "p_group_id": string }; Returns: string
                           },
"resume_session":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"save_goal":
{ Args: { "p_deadline"?: string,"p_goal_id"?: string,"p_group_ids": (string)[],"p_target_hours"?: number,"p_title": string,"p_visibility": string }; Returns: string
                           },
"save_group_goal":
{ Args: { "p_deadline"?: string,"p_group_id": string,"p_target_hours"?: number,"p_title": string }; Returns: string
                           },
"save_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string }; Returns: undefined
                           },
"send_connection_request":
{ Args: { "p_username": string }; Returns: string
                           },
"set_resting":
{ Args: { "p_is_resting": boolean }; Returns: undefined
                           },
"set_session_photo":
{ Args: { "p_path"?: string,"p_session_id": string }; Returns: string
                           },
"start_session":
{ Args: { "p_goal_id": string }; Returns: string
                           },
"sync_my_timer":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"toggle_reaction":
{ Args: { "p_kind": string,"p_session_id": string }; Returns: boolean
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
