export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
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
      app_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string | null
          value: Json
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string | null
          value: Json
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string | null
          value?: Json
        }
        Relationships: []
      }
      collection_matches: {
        Row: {
          added_at: string | null
          added_by: string
          approval_status: Database["public"]["Enums"]["approval_status"]
          collection_id: string
          id: string
          match_id: string
        }
        Insert: {
          added_at?: string | null
          added_by: string
          approval_status?: Database["public"]["Enums"]["approval_status"]
          collection_id: string
          id?: string
          match_id: string
        }
        Update: {
          added_at?: string | null
          added_by?: string
          approval_status?: Database["public"]["Enums"]["approval_status"]
          collection_id?: string
          id?: string
          match_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_matches_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_matches_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_members: {
        Row: {
          collection_id: string
          id: string
          joined_at: string | null
          role: Database["public"]["Enums"]["collection_role"]
          user_id: string
        }
        Insert: {
          collection_id: string
          id?: string
          joined_at?: string | null
          role?: Database["public"]["Enums"]["collection_role"]
          user_id: string
        }
        Update: {
          collection_id?: string
          id?: string
          joined_at?: string | null
          role?: Database["public"]["Enums"]["collection_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_members_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      collections: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_personal: boolean
          is_public: boolean
          match_add_permission: Database["public"]["Enums"]["match_add_permission"]
          name: string
          owner_id: string
          require_confirmation: boolean
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_personal?: boolean
          is_public?: boolean
          match_add_permission?: Database["public"]["Enums"]["match_add_permission"]
          name: string
          owner_id: string
          require_confirmation?: boolean
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_personal?: boolean
          is_public?: boolean
          match_add_permission?: Database["public"]["Enums"]["match_add_permission"]
          name?: string
          owner_id?: string
          require_confirmation?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "collections_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      decks: {
        Row: {
          bracket: number
          color_identity: string[]
          commander_image_uri: string | null
          commander_name: string
          commander_scryfall_id: string | null
          created_at: string | null
          deck_name: string | null
          id: string
          is_active: boolean
          owner_id: string
          partner_image_uri: string | null
          partner_name: string | null
          partner_scryfall_id: string | null
        }
        Insert: {
          bracket?: number
          color_identity?: string[]
          commander_image_uri?: string | null
          commander_name: string
          commander_scryfall_id?: string | null
          created_at?: string | null
          deck_name?: string | null
          id?: string
          is_active?: boolean
          owner_id: string
          partner_image_uri?: string | null
          partner_name?: string | null
          partner_scryfall_id?: string | null
        }
        Update: {
          bracket?: number
          color_identity?: string[]
          commander_image_uri?: string | null
          commander_name?: string
          commander_scryfall_id?: string | null
          created_at?: string | null
          deck_name?: string | null
          id?: string
          is_active?: boolean
          owner_id?: string
          partner_image_uri?: string | null
          partner_name?: string | null
          partner_scryfall_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "decks_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      formats: {
        Row: {
          config: Json
          has_teams: boolean
          id: string
          is_active: boolean
          max_players: number | null
          min_players: number
          name: string
          slug: string
          win_condition_type: Database["public"]["Enums"]["win_condition_type"]
        }
        Insert: {
          config?: Json
          has_teams?: boolean
          id?: string
          is_active?: boolean
          max_players?: number | null
          min_players: number
          name: string
          slug: string
          win_condition_type: Database["public"]["Enums"]["win_condition_type"]
        }
        Update: {
          config?: Json
          has_teams?: boolean
          id?: string
          is_active?: boolean
          max_players?: number | null
          min_players?: number
          name?: string
          slug?: string
          win_condition_type?: Database["public"]["Enums"]["win_condition_type"]
        }
        Relationships: []
      }
      friends: {
        Row: {
          addressee_id: string
          created_at: string | null
          id: string
          requester_id: string
          status: Database["public"]["Enums"]["friendship_status"]
        }
        Insert: {
          addressee_id: string
          created_at?: string | null
          id?: string
          requester_id: string
          status?: Database["public"]["Enums"]["friendship_status"]
        }
        Update: {
          addressee_id?: string
          created_at?: string | null
          id?: string
          requester_id?: string
          status?: Database["public"]["Enums"]["friendship_status"]
        }
        Relationships: [
          {
            foreignKeyName: "friends_addressee_id_fkey"
            columns: ["addressee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friends_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      match_participants: {
        Row: {
          bracket: number
          confirmed_at: string | null
          created_at: string | null
          deck_id: string | null
          guest_commander_name: string | null
          id: string
          is_winner: boolean
          match_id: string
          participant_data: Json
          participant_status: Database["public"]["Enums"]["participant_status"]
          placeholder_name: string | null
          pod_player_id: string | null
          team: string | null
          user_id: string | null
        }
        Insert: {
          bracket: number
          confirmed_at?: string | null
          created_at?: string | null
          deck_id?: string | null
          guest_commander_name?: string | null
          id?: string
          is_winner?: boolean
          match_id: string
          participant_data?: Json
          participant_status?: Database["public"]["Enums"]["participant_status"]
          placeholder_name?: string | null
          pod_player_id?: string | null
          team?: string | null
          user_id?: string | null
        }
        Update: {
          bracket?: number
          confirmed_at?: string | null
          created_at?: string | null
          deck_id?: string | null
          guest_commander_name?: string | null
          id?: string
          is_winner?: boolean
          match_id?: string
          participant_data?: Json
          participant_status?: Database["public"]["Enums"]["participant_status"]
          placeholder_name?: string | null
          pod_player_id?: string | null
          team?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "match_participants_deck_id_fkey"
            columns: ["deck_id"]
            isOneToOne: false
            referencedRelation: "decks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_participants_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_participants_pod_player_id_fkey"
            columns: ["pod_player_id"]
            isOneToOne: false
            referencedRelation: "pod_player_ratings"
            referencedColumns: ["pod_player_id"]
          },
          {
            foreignKeyName: "match_participants_pod_player_id_fkey"
            columns: ["pod_player_id"]
            isOneToOne: false
            referencedRelation: "pod_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          created_at: string | null
          created_by: string
          format_id: string
          id: string
          locks_at: string | null
          match_data: Json
          notes: string | null
          played_at: string
          pod_id: string | null
        }
        Insert: {
          created_at?: string | null
          created_by: string
          format_id: string
          id?: string
          locks_at?: string | null
          match_data?: Json
          notes?: string | null
          played_at?: string
          pod_id?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string
          format_id?: string
          id?: string
          locks_at?: string | null
          match_data?: Json
          notes?: string | null
          played_at?: string
          pod_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_format_id_fkey"
            columns: ["format_id"]
            isOneToOne: false
            referencedRelation: "formats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_pod_id_fkey"
            columns: ["pod_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          created_at: string | null
          data: Json
          dismissed_at: string | null
          entity_id: string
          entity_type: Database["public"]["Enums"]["notification_entity_type"]
          expires_at: string | null
          id: string
          read_at: string | null
          recipient_id: string
          seen_at: string | null
          triggered_by: string | null
          type: Database["public"]["Enums"]["notification_type"]
        }
        Insert: {
          actor_id?: string | null
          created_at?: string | null
          data?: Json
          dismissed_at?: string | null
          entity_id: string
          entity_type: Database["public"]["Enums"]["notification_entity_type"]
          expires_at?: string | null
          id?: string
          read_at?: string | null
          recipient_id: string
          seen_at?: string | null
          triggered_by?: string | null
          type: Database["public"]["Enums"]["notification_type"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string | null
          data?: Json
          dismissed_at?: string | null
          entity_id?: string
          entity_type?: Database["public"]["Enums"]["notification_entity_type"]
          expires_at?: string | null
          id?: string
          read_at?: string | null
          recipient_id?: string
          seen_at?: string | null
          triggered_by?: string | null
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_triggered_by_fkey"
            columns: ["triggered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      old_usernames: {
        Row: {
          released_at: string
          user_id: string
          username: string
        }
        Insert: {
          released_at?: string
          user_id: string
          username: string
        }
        Update: {
          released_at?: string
          user_id?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "old_usernames_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_invites: {
        Row: {
          collection_id: string
          created_at: string
          created_by: string | null
          token: string
        }
        Insert: {
          collection_id: string
          created_at?: string
          created_by?: string | null
          token?: string
        }
        Update: {
          collection_id?: string
          created_at?: string
          created_by?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "pod_invites_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: true
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_player_claim_requests: {
        Row: {
          collection_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          pod_player_id: string
          requester_id: string
          status: Database["public"]["Enums"]["pod_player_claim_status"]
        }
        Insert: {
          collection_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          pod_player_id: string
          requester_id: string
          status?: Database["public"]["Enums"]["pod_player_claim_status"]
        }
        Update: {
          collection_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          pod_player_id?: string
          requester_id?: string
          status?: Database["public"]["Enums"]["pod_player_claim_status"]
        }
        Relationships: [
          {
            foreignKeyName: "pod_player_claim_requests_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_player_claim_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_player_claim_requests_pod_player_id_fkey"
            columns: ["pod_player_id"]
            isOneToOne: false
            referencedRelation: "pod_player_ratings"
            referencedColumns: ["pod_player_id"]
          },
          {
            foreignKeyName: "pod_player_claim_requests_pod_player_id_fkey"
            columns: ["pod_player_id"]
            isOneToOne: false
            referencedRelation: "pod_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_player_claim_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_player_invites: {
        Row: {
          created_at: string
          created_by: string | null
          pod_player_id: string
          token: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          pod_player_id: string
          token?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          pod_player_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "pod_player_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_player_invites_pod_player_id_fkey"
            columns: ["pod_player_id"]
            isOneToOne: true
            referencedRelation: "pod_player_ratings"
            referencedColumns: ["pod_player_id"]
          },
          {
            foreignKeyName: "pod_player_invites_pod_player_id_fkey"
            columns: ["pod_player_id"]
            isOneToOne: true
            referencedRelation: "pod_players"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_players: {
        Row: {
          claimed_at: string | null
          collection_id: string
          created_at: string
          created_by: string | null
          default_commander_name: string | null
          display_name: string
          id: string
          user_id: string | null
        }
        Insert: {
          claimed_at?: string | null
          collection_id: string
          created_at?: string
          created_by?: string | null
          default_commander_name?: string | null
          display_name: string
          id?: string
          user_id?: string | null
        }
        Update: {
          claimed_at?: string | null
          collection_id?: string
          created_at?: string
          created_by?: string | null
          default_commander_name?: string | null
          display_name?: string
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pod_players_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_players_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_players_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_rating_history: {
        Row: {
          collection_id: string
          created_at: string
          delta: number
          format_id: string
          id: string
          is_win: boolean
          k_factor: number
          match_id: string
          opponent_avg_bracket: number
          opponent_avg_rating: number
          played_at: string
          player_bracket: number
          pod_player_id: string
          rating_after: number
          rating_before: number
        }
        Insert: {
          collection_id: string
          created_at?: string
          delta: number
          format_id: string
          id?: string
          is_win: boolean
          k_factor: number
          match_id: string
          opponent_avg_bracket: number
          opponent_avg_rating: number
          played_at: string
          player_bracket: number
          pod_player_id: string
          rating_after: number
          rating_before: number
        }
        Update: {
          collection_id?: string
          created_at?: string
          delta?: number
          format_id?: string
          id?: string
          is_win?: boolean
          k_factor?: number
          match_id?: string
          opponent_avg_bracket?: number
          opponent_avg_rating?: number
          played_at?: string
          player_bracket?: number
          pod_player_id?: string
          rating_after?: number
          rating_before?: number
        }
        Relationships: [
          {
            foreignKeyName: "pod_rating_history_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_rating_history_format_id_fkey"
            columns: ["format_id"]
            isOneToOne: false
            referencedRelation: "formats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_rating_history_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_rating_history_pod_player_id_fkey"
            columns: ["pod_player_id"]
            isOneToOne: false
            referencedRelation: "pod_player_ratings"
            referencedColumns: ["pod_player_id"]
          },
          {
            foreignKeyName: "pod_rating_history_pod_player_id_fkey"
            columns: ["pod_player_id"]
            isOneToOne: false
            referencedRelation: "pod_players"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_ratings: {
        Row: {
          collection_id: string
          format_id: string
          matches_played: number
          pod_player_id: string
          rating: number
          updated_at: string
          wins: number
        }
        Insert: {
          collection_id: string
          format_id: string
          matches_played?: number
          pod_player_id: string
          rating?: number
          updated_at?: string
          wins?: number
        }
        Update: {
          collection_id?: string
          format_id?: string
          matches_played?: number
          pod_player_id?: string
          rating?: number
          updated_at?: string
          wins?: number
        }
        Relationships: [
          {
            foreignKeyName: "pod_ratings_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_ratings_format_id_fkey"
            columns: ["format_id"]
            isOneToOne: false
            referencedRelation: "formats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_ratings_pod_player_id_fkey"
            columns: ["pod_player_id"]
            isOneToOne: false
            referencedRelation: "pod_player_ratings"
            referencedColumns: ["pod_player_id"]
          },
          {
            foreignKeyName: "pod_ratings_pod_player_id_fkey"
            columns: ["pod_player_id"]
            isOneToOne: false
            referencedRelation: "pod_players"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          display_name: string | null
          id: string
          onboarded_at: string | null
          username: string
          username_changed_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          display_name?: string | null
          id: string
          onboarded_at?: string | null
          username: string
          username_changed_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          display_name?: string | null
          id?: string
          onboarded_at?: string | null
          username?: string
          username_changed_at?: string | null
        }
        Relationships: []
      }
      recalculation_log: {
        Row: {
          batch_size: number
          completed_at: string | null
          created_at: string | null
          error_message: string | null
          id: string
          matches_failed: number
          matches_processed: number
          started_at: string
          triggered_by: string
        }
        Insert: {
          batch_size: number
          completed_at?: string | null
          created_at?: string | null
          error_message?: string | null
          id?: string
          matches_failed?: number
          matches_processed?: number
          started_at?: string
          triggered_by?: string
        }
        Update: {
          batch_size?: number
          completed_at?: string | null
          created_at?: string | null
          error_message?: string | null
          id?: string
          matches_failed?: number
          matches_processed?: number
          started_at?: string
          triggered_by?: string
        }
        Relationships: []
      }
    }
    Views: {
      pod_player_ratings: {
        Row: {
          collection_id: string | null
          display_name: string | null
          matches_played: number | null
          pod_player_id: string | null
          rating: number | null
          user_id: string | null
          wins: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pod_players_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_players_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _claim_pod_player: {
        Args: { p_pod_player_id: string; p_uid: string }
        Returns: string
      }
      _personal_pod_for: { Args: { p_user_id: string }; Returns: string }
      _pod_player_for_guest: {
        Args: {
          p_collection_id: string
          p_commander: string
          p_created_by: string
          p_name: string
        }
        Returns: string
      }
      _pod_player_for_user: {
        Args: { p_collection_id: string; p_user_id: string }
        Returns: string
      }
      _replay_pod_ratings: { Args: { p_pod: string }; Returns: number }
      _replay_pods: { Args: { p_pods: string[] }; Returns: undefined }
      _request_pod_player_claim: {
        Args: { p_pod_player_id: string; p_uid: string }
        Returns: {
          collection_id: string
          status: string
        }[]
      }
      add_pod_guest: {
        Args: { p_collection_id: string; p_commander?: string; p_name: string }
        Returns: string
      }
      cleanup_expired_notifications: { Args: never; Returns: number }
      create_notification: {
        Args: {
          p_actor_id: string
          p_data?: Json
          p_entity_id: string
          p_entity_type: Database["public"]["Enums"]["notification_entity_type"]
          p_recipient_id: string
          p_type: Database["public"]["Enums"]["notification_type"]
        }
        Returns: {
          actor_id: string | null
          created_at: string | null
          data: Json
          dismissed_at: string | null
          entity_id: string
          entity_type: Database["public"]["Enums"]["notification_entity_type"]
          expires_at: string | null
          id: string
          read_at: string | null
          recipient_id: string
          seen_at: string | null
          triggered_by: string | null
          type: Database["public"]["Enums"]["notification_type"]
        }
        SetofOptions: {
          from: "*"
          to: "notifications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_username_for: {
        Args: { p_old_username: string }
        Returns: string
      }
      decide_pod_player_claim: {
        Args: { p_approve: boolean; p_request_id: string }
        Returns: string
      }
      dismiss_notifications: {
        Args: { p_notification_ids?: string[]; p_recipient_id: string }
        Returns: number
      }
      generate_invite_token: { Args: { length?: number }; Returns: string }
      get_app_setting: {
        Args: { p_key: string; p_path?: string }
        Returns: Json
      }
      get_deck_stats: {
        Args: { p_deck_id: string }
        Returns: {
          games_played: number
          losses: number
          win_rate: number
          wins: number
        }[]
      }
      get_notification_ttl: {
        Args: { p_type: Database["public"]["Enums"]["notification_type"] }
        Returns: string
      }
      get_or_create_personal_pod: { Args: never; Returns: string }
      get_or_create_pod_invite: {
        Args: { p_collection_id: string }
        Returns: string
      }
      get_or_create_pod_player_invite: {
        Args: { p_pod_player_id: string }
        Returns: string
      }
      get_pod_invite: { Args: { p_token: string }; Returns: Json }
      get_pod_player_invite: {
        Args: { p_token: string }
        Returns: {
          already_in_pod: boolean
          collection_id: string
          collection_name: string
          commander_names: string[]
          display_name: string
          is_claimed: boolean
          is_pod_owner: boolean
          match_count: number
          pod_player_id: string
          request_status: string
        }[]
      }
      get_unread_notification_count: {
        Args: { p_recipient_id: string }
        Returns: number
      }
      get_unseen_notification_count: {
        Args: { p_recipient_id: string }
        Returns: number
      }
      get_user_stats: {
        Args: { p_format_id?: string; p_user_id: string }
        Returns: {
          losses: number
          total_matches: number
          win_rate: number
          wins: number
        }[]
      }
      is_allowed_avatar: {
        Args: { p_avatar: string; p_user_id: string }
        Returns: boolean
      }
      is_collection_member: {
        Args: { p_collection_id: string; p_user_id: string }
        Returns: boolean
      }
      is_collection_owner: {
        Args: { p_collection_id: string; p_user_id: string }
        Returns: boolean
      }
      is_collection_public: {
        Args: { p_collection_id: string }
        Returns: boolean
      }
      is_valid_username: { Args: { p_username: string }; Returns: boolean }
      join_pod_by_invite: { Args: { p_token: string }; Returns: string }
      mark_notifications_read: {
        Args: { p_notification_ids?: string[]; p_recipient_id: string }
        Returns: number
      }
      mark_notifications_seen: {
        Args: { p_notification_ids?: string[]; p_recipient_id: string }
        Returns: number
      }
      own_avatar_file_count: { Args: never; Returns: number }
      replay_all_pod_ratings: {
        Args: { p_dry_run?: boolean; p_triggered_by?: string }
        Returns: Json
      }
      request_pod_guest_claim: {
        Args: { p_pod_player_id: string; p_token: string }
        Returns: {
          collection_id: string
          status: string
        }[]
      }
      request_pod_player_claim: {
        Args: { p_token: string }
        Returns: {
          collection_id: string
          status: string
        }[]
      }
      username_available: { Args: { p_username: string }; Returns: boolean }
    }
    Enums: {
      approval_status: "approved" | "pending" | "rejected"
      collection_role: "owner" | "member"
      friendship_status: "pending" | "accepted" | "blocked"
      match_add_permission:
        | "owner_only"
        | "any_member"
        | "any_member_approval_required"
      notification_entity_type: "match" | "collection" | "player" | "deck"
      notification_type:
        | "match_pending_confirmation"
        | "match_pending_approval"
        | "collection_invite"
        | "collection_join_request"
        | "friend_request"
        | "friend_accepted"
        | "match_logged"
        | "pod_player_claim_request"
        | "pod_player_claim_approved"
        | "pod_player_claim_declined"
      participant_status: "pending" | "confirmed" | "auto_confirmed"
      pod_player_claim_status: "pending" | "approved" | "declined"
      win_condition_type:
        | "last_standing"
        | "eliminate_team"
        | "eliminate_targets"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      approval_status: ["approved", "pending", "rejected"],
      collection_role: ["owner", "member"],
      friendship_status: ["pending", "accepted", "blocked"],
      match_add_permission: [
        "owner_only",
        "any_member",
        "any_member_approval_required",
      ],
      notification_entity_type: ["match", "collection", "player", "deck"],
      notification_type: [
        "match_pending_confirmation",
        "match_pending_approval",
        "collection_invite",
        "collection_join_request",
        "friend_request",
        "friend_accepted",
        "match_logged",
        "pod_player_claim_request",
        "pod_player_claim_approved",
        "pod_player_claim_declined",
      ],
      participant_status: ["pending", "confirmed", "auto_confirmed"],
      pod_player_claim_status: ["pending", "approved", "declined"],
      win_condition_type: [
        "last_standing",
        "eliminate_team",
        "eliminate_targets",
      ],
    },
  },
} as const

