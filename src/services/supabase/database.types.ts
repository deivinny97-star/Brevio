export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          email: string;
          phone: string | null;
          avatar_url: string | null;
          accepted_terms_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          email: string;
          phone?: string | null;
          avatar_url?: string | null;
          accepted_terms_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        /** email é sincronizado exclusivamente via trigger a partir de auth.users. */
        Update: {
          full_name?: string;
          phone?: string | null;
          avatar_url?: string | null;
          accepted_terms_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      segments: {
        Row: {
          id: string;
          slug: string;
          name: string;
          description: string;
          module_key: string;
          internal_group: Database['public']['Enums']['internal_segment_group'];
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      plans: {
        Row: {
          id: string;
          code: string;
          name: string;
          audience_label: string;
          description: string;
          price_monthly_cents: number;
          currency: string;
          max_businesses: number;
          max_members: number;
          features: Json;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      businesses: {
        Row: {
          id: string;
          owner_id: string;
          segment_id: string;
          name: string;
          description: string | null;
          legal_name: string | null;
          document_number: string | null;
          phone: string | null;
          email: string | null;
          address: string | null;
          city: string | null;
          state: string | null;
          postal_code: string | null;
          timezone: string;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          segment_id: string;
          name: string;
          description?: string | null;
          legal_name?: string | null;
          document_number?: string | null;
          phone?: string | null;
          email?: string | null;
          address?: string | null;
          city?: string | null;
          state?: string | null;
          postal_code?: string | null;
          timezone?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        /** Alterações em owner_id, segment_id e is_active são restringidas a 'owner' no banco. */
        Update: {
          owner_id?: string;
          segment_id?: string;
          name?: string;
          description?: string | null;
          legal_name?: string | null;
          document_number?: string | null;
          phone?: string | null;
          email?: string | null;
          address?: string | null;
          city?: string | null;
          state?: string | null;
          postal_code?: string | null;
          timezone?: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'businesses_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'businesses_segment_id_fkey';
            columns: ['segment_id'];
            isOneToOne: false;
            referencedRelation: 'segments';
            referencedColumns: ['id'];
          },
        ];
      };
      business_members: {
        Row: {
          id: string;
          business_id: string;
          user_id: string;
          role: Database['public']['Enums']['business_role'];
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          user_id: string;
          role?: Database['public']['Enums']['business_role'];
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          role?: Database['public']['Enums']['business_role'];
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'business_members_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'business_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      subscriptions: {
        Row: {
          id: string;
          business_id: string;
          plan_id: string;
          status: Database['public']['Enums']['subscription_status'];
          provider: string;
          external_subscription_id: string | null;
          external_customer_id: string | null;
          current_period_start: string;
          current_period_end: string | null;
          canceled_at: string | null;
          created_at: string;
          updated_at: string;
        };
        /** Escrita restrita exclusivamente ao backend/Edge Function. */
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'subscriptions_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'subscriptions_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'plans';
            referencedColumns: ['id'];
          },
        ];
      };
      customers: {
        Row: {
          id: string;
          business_id: string;
          full_name: string;
          email: string | null;
          phone: string | null;
          phone_normalized: string | null;
          notes: string | null;
          consent_marketing: boolean;
          is_active: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          full_name: string;
          email?: string | null;
          phone?: string | null;
          notes?: string | null;
          consent_marketing?: boolean;
          is_active?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string;
          email?: string | null;
          phone?: string | null;
          notes?: string | null;
          consent_marketing?: boolean;
          is_active?: boolean;
          archived_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'customers_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      catalog_categories: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          description: string | null;
          scope: Database['public']['Enums']['catalog_category_scope'];
          is_active: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          description?: string | null;
          scope?: Database['public']['Enums']['catalog_category_scope'];
          is_active?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          description?: string | null;
          scope?: Database['public']['Enums']['catalog_category_scope'];
          is_active?: boolean;
          archived_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'catalog_categories_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      services: {
        Row: {
          id: string;
          business_id: string;
          category_id: string | null;
          name: string;
          description: string | null;
          duration_minutes: number | null;
          price_cents: number;
          is_active: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          category_id?: string | null;
          name: string;
          description?: string | null;
          duration_minutes?: number | null;
          price_cents?: number;
          is_active?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          category_id?: string | null;
          name?: string;
          description?: string | null;
          duration_minutes?: number | null;
          price_cents?: number;
          is_active?: boolean;
          archived_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'services_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'fk_services_category_same_business';
            columns: ['category_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'catalog_categories';
            referencedColumns: ['id', 'business_id'];
          },
        ];
      };
      products: {
        Row: {
          id: string;
          business_id: string;
          category_id: string | null;
          sku: string | null;
          barcode: string | null;
          name: string;
          description: string | null;
          price_cents: number;
          cost_cents: number | null;
          track_inventory: boolean;
          stock_quantity: number;
          min_stock_quantity: number;
          is_active: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          category_id?: string | null;
          sku?: string | null;
          barcode?: string | null;
          name: string;
          description?: string | null;
          price_cents?: number;
          cost_cents?: number | null;
          track_inventory?: boolean;
          stock_quantity?: number;
          min_stock_quantity?: number;
          is_active?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        /** Alteração direta de stock_quantity é bloqueada por trigger no banco. */
        Update: {
          category_id?: string | null;
          sku?: string | null;
          barcode?: string | null;
          name?: string;
          description?: string | null;
          price_cents?: number;
          cost_cents?: number | null;
          track_inventory?: boolean;
          min_stock_quantity?: number;
          is_active?: boolean;
          archived_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'products_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'fk_products_category_same_business';
            columns: ['category_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'catalog_categories';
            referencedColumns: ['id', 'business_id'];
          },
        ];
      };
      inventory_movements: {
        Row: {
          id: string;
          business_id: string;
          product_id: string;
          movement_type: Database['public']['Enums']['stock_movement_type'];
          quantity: number;
          previous_balance: number;
          new_balance: number;
          reason: string;
          idempotency_key: string;
          reference_type: string | null;
          reference_id: string | null;
          variant_id: string | null;
          created_by: string | null;
          created_at: string;
        };
        /** Escrita exclusiva via RPC atômica record_inventory_movement. */
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'inventory_movements_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'fk_inventory_movements_product_same_business';
            columns: ['product_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id', 'business_id'];
          },
          {
            foreignKeyName: 'inventory_movements_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      transactions: {
        Row: {
          id: string;
          business_id: string;
          customer_id: string | null;
          type: Database['public']['Enums']['transaction_type'];
          category: string;
          description: string;
          amount_cents: number;
          occurred_at: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          customer_id?: string | null;
          type: Database['public']['Enums']['transaction_type'];
          category?: string;
          description: string;
          amount_cents: number;
          occurred_at?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          customer_id?: string | null;
          type?: Database['public']['Enums']['transaction_type'];
          category?: string;
          description?: string;
          amount_cents?: number;
          occurred_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'transactions_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'fk_transactions_customer_same_business';
            columns: ['customer_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id', 'business_id'];
          },
          {
            foreignKeyName: 'transactions_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      audit_logs: {
        Row: {
          id: string;
          business_id: string | null;
          actor_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          metadata: Json;
          created_at: string;
        };
        /** Inserção exclusiva via triggers/funções seguras do servidor. */
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'audit_logs_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'audit_logs_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      business_hours: {
        Row: {
          id: string;
          business_id: string;
          day_of_week: number;
          is_open: boolean;
          open_time: string;
          close_time: string;
          break_start: string | null;
          break_end: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          day_of_week: number;
          is_open?: boolean;
          open_time?: string;
          close_time?: string;
          break_start?: string | null;
          break_end?: string | null;
        };
        Update: {
          is_open?: boolean;
          open_time?: string;
          close_time?: string;
          break_start?: string | null;
          break_end?: string | null;
        };
        Relationships: [];
      };
      business_unavailable_dates: {
        Row: {
          id: string;
          business_id: string;
          unavailable_date: string;
          reason: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          unavailable_date: string;
          reason?: string;
        };
        Update: never;
        Relationships: [];
      };
      professionals: {
        Row: {
          id: string;
          business_id: string;
          member_id: string | null;
          name: string;
          role_label: string | null;
          is_active: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          member_id?: string | null;
          name: string;
          role_label?: string | null;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          role_label?: string | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      professional_availability: {
        Row: {
          id: string;
          business_id: string;
          professional_id: string;
          day_of_week: number;
          is_available: boolean;
          start_time: string;
          end_time: string;
          break_start: string | null;
          break_end: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          professional_id: string;
          day_of_week: number;
          is_available?: boolean;
          start_time?: string;
          end_time?: string;
          break_start?: string | null;
          break_end?: string | null;
        };
        Update: {
          is_available?: boolean;
          start_time?: string;
          end_time?: string;
          break_start?: string | null;
          break_end?: string | null;
        };
        Relationships: [];
      };
      customer_pets: {
        Row: {
          id: string;
          business_id: string;
          customer_id: string;
          name: string;
          species: string;
          breed: string | null;
          size_label: string | null;
          notes: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          customer_id: string;
          name: string;
          species?: string;
          breed?: string | null;
          size_label?: string | null;
          notes?: string | null;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          species?: string;
          breed?: string | null;
          size_label?: string | null;
          notes?: string | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      customer_vehicles: {
        Row: {
          id: string;
          business_id: string;
          customer_id: string;
          brand: string;
          model: string;
          year: number | null;
          plate: string | null;
          color: string | null;
          notes: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          customer_id: string;
          brand: string;
          model: string;
          year?: number | null;
          plate?: string | null;
          color?: string | null;
          notes?: string | null;
          is_active?: boolean;
        };
        Update: {
          brand?: string;
          model?: string;
          year?: number | null;
          plate?: string | null;
          color?: string | null;
          notes?: string | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      appointments: {
        Row: {
          id: string;
          business_id: string;
          customer_id: string;
          professional_id: string;
          pet_id: string | null;
          vehicle_id: string | null;
          status: Database['public']['Enums']['appointment_status'];
          starts_at: string;
          ends_at: string;
          duration_minutes: number;
          total_cents: number;
          queue_date: string | null;
          queue_number: number | null;
          notes: string | null;
          payment_method: Database['public']['Enums']['payment_method'] | null;
          canceled_reason: string | null;
          canceled_by: string | null;
          canceled_at: string | null;
          completed_at: string | null;
          idempotency_key: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      appointment_queue_counters: {
        Row: {
          business_id: string;
          queue_date: string;
          last_number: number;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      appointment_items: {
        Row: {
          id: string;
          business_id: string;
          appointment_id: string;
          service_id: string;
          service_name: string;
          duration_minutes: number;
          price_cents: number;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      product_variants: {
        Row: {
          id: string;
          business_id: string;
          product_id: string;
          label: string;
          size: string | null;
          color: string | null;
          model: string | null;
          sku: string | null;
          barcode: string | null;
          price_override_cents: number | null;
          stock_quantity: number;
          min_stock_quantity: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          product_id: string;
          label: string;
          size?: string | null;
          color?: string | null;
          model?: string | null;
          sku?: string | null;
          barcode?: string | null;
          price_override_cents?: number | null;
          min_stock_quantity?: number;
          is_active?: boolean;
        };
        Update: {
          label?: string;
          size?: string | null;
          color?: string | null;
          model?: string | null;
          sku?: string | null;
          barcode?: string | null;
          price_override_cents?: number | null;
          min_stock_quantity?: number;
          is_active?: boolean;
        };
        Relationships: [];
      };
      sales: {
        Row: {
          id: string;
          business_id: string;
          sale_number: number;
          customer_id: string | null;
          status: Database['public']['Enums']['sale_status'];
          subtotal_cents: number;
          discount_cents: number;
          total_cents: number;
          payment_method: Database['public']['Enums']['payment_method'];
          notes: string | null;
          idempotency_key: string;
          created_by: string | null;
          canceled_by: string | null;
          canceled_reason: string | null;
          canceled_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      sale_items: {
        Row: {
          id: string;
          business_id: string;
          sale_id: string;
          product_id: string;
          variant_id: string | null;
          product_name: string;
          variant_label: string | null;
          quantity: number;
          unit_price_cents: number;
          line_total_cents: number;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      work_orders: {
        Row: {
          id: string;
          business_id: string;
          order_number: number;
          customer_id: string;
          vehicle_id: string;
          professional_id: string | null;
          status: Database['public']['Enums']['work_order_status'];
          reported_issue: string;
          diagnosis_notes: string | null;
          estimated_delivery_at: string | null;
          services_total_cents: number;
          parts_total_cents: number;
          discount_cents: number;
          total_cents: number;
          payment_method: Database['public']['Enums']['payment_method'] | null;
          idempotency_key: string | null;
          completed_at: string | null;
          delivered_at: string | null;
          canceled_at: string | null;
          canceled_reason: string | null;
          canceled_by: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      work_order_items: {
        Row: {
          id: string;
          business_id: string;
          work_order_id: string;
          item_type: string;
          service_id: string | null;
          product_id: string | null;
          description: string;
          quantity: number;
          unit_price_cents: number;
          line_total_cents: number;
          stock_deducted: boolean;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      dining_tables: {
        Row: {
          id: string;
          business_id: string;
          label: string;
          capacity: number;
          status: Database['public']['Enums']['dining_table_status'];
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          label: string;
          capacity?: number;
          status?: Database['public']['Enums']['dining_table_status'];
          is_active?: boolean;
        };
        Update: {
          label?: string;
          capacity?: number;
          status?: Database['public']['Enums']['dining_table_status'];
          is_active?: boolean;
        };
        Relationships: [];
      };
      product_modifiers: {
        Row: {
          id: string;
          business_id: string;
          product_id: string | null;
          modifier_type: Database['public']['Enums']['product_modifier_type'];
          name: string;
          price_cents: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          product_id?: string | null;
          modifier_type: Database['public']['Enums']['product_modifier_type'];
          name: string;
          price_cents?: number;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          price_cents?: number;
          is_active?: boolean;
        };
        Relationships: [];
      };
      food_orders: {
        Row: {
          id: string;
          business_id: string;
          order_number: number;
          mode: Database['public']['Enums']['food_order_mode'];
          status: Database['public']['Enums']['food_order_status'];
          customer_id: string | null;
          table_id: string | null;
          subtotal_cents: number;
          discount_cents: number;
          total_cents: number;
          payment_method: Database['public']['Enums']['payment_method'] | null;
          notes: string | null;
          idempotency_key: string;
          started_preparing_at: string | null;
          ready_at: string | null;
          completed_at: string | null;
          canceled_at: string | null;
          canceled_reason: string | null;
          canceled_by: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      food_order_items: {
        Row: {
          id: string;
          business_id: string;
          food_order_id: string;
          product_id: string;
          product_name: string;
          quantity: number;
          unit_price_cents: number;
          modifiers_json: Json;
          modifiers_total_cents: number;
          line_total_cents: number;
          notes: string | null;
          stock_deducted: boolean;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_business_member: {
        Args: { target_business_id: string };
        Returns: boolean;
      };
      has_business_role: {
        Args: {
          target_business_id: string;
          allowed_roles: Database['public']['Enums']['business_role'][];
        };
        Returns: boolean;
      };
      create_business_with_owner: {
        Args: {
          p_name: string;
          p_segment_slug: string;
          p_description?: string | null;
          p_phone?: string | null;
          p_email?: string | null;
          p_address?: string | null;
          p_city?: string | null;
          p_state?: string | null;
          p_postal_code?: string | null;
          p_timezone?: string | null;
        };
        Returns: Array<{
          id: string;
          owner_id: string;
          segment_id: string;
          segment_slug: string;
          segment_name: string;
          module_key: string;
          name: string;
          description: string | null;
          legal_name: string | null;
          phone: string | null;
          email: string | null;
          address: string | null;
          city: string | null;
          state: string | null;
          postal_code: string | null;
          timezone: string;
          is_active: boolean;
          membership_id: string;
          role: Database['public']['Enums']['business_role'];
          created_at: string;
          updated_at: string;
        }>;
      };
      get_business_members: {
        Args: { target_business_id: string };
        Returns: Array<{
          membership_id: string;
          business_id: string;
          user_id: string;
          role: Database['public']['Enums']['business_role'];
          is_active: boolean;
          full_name: string;
          email: string | null;
          created_at: string;
          updated_at: string;
        }>;
      };
      search_business_customers: {
        Args: {
          p_business_id: string;
          p_search?: string | null;
          p_status?: string;
          p_page?: number;
          p_page_size?: number;
        };
        Returns: Array<{
          id: string;
          business_id: string;
          full_name: string;
          phone: string | null;
          email: string | null;
          notes: string | null;
          is_active: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
          total_count: number;
        }>;
      };
      search_business_categories: {
        Args: {
          p_business_id: string;
          p_search?: string | null;
          p_scope?: string;
          p_status?: string;
          p_page?: number;
          p_page_size?: number;
        };
        Returns: Array<{
          id: string;
          business_id: string;
          name: string;
          description: string | null;
          scope: Database['public']['Enums']['catalog_category_scope'];
          is_active: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
          total_count: number;
        }>;
      };
      search_business_services: {
        Args: {
          p_business_id: string;
          p_search?: string | null;
          p_category_id?: string | null;
          p_status?: string;
          p_page?: number;
          p_page_size?: number;
        };
        Returns: Array<{
          id: string;
          business_id: string;
          category_id: string | null;
          category_name: string | null;
          name: string;
          description: string | null;
          duration_minutes: number | null;
          price_cents: number;
          is_active: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
          total_count: number;
        }>;
      };
      search_business_products: {
        Args: {
          p_business_id: string;
          p_search?: string | null;
          p_category_id?: string | null;
          p_status?: string;
          p_stock_filter?: string;
          p_page?: number;
          p_page_size?: number;
        };
        Returns: Array<{
          id: string;
          business_id: string;
          category_id: string | null;
          category_name: string | null;
          sku: string | null;
          barcode: string | null;
          name: string;
          description: string | null;
          price_cents: number;
          cost_cents: number | null;
          track_inventory: boolean;
          stock_quantity: number;
          min_stock_quantity: number;
          is_active: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
          total_count: number;
        }>;
      };
      get_business_inventory_movements: {
        Args: {
          p_business_id: string;
          p_product_id?: string | null;
          p_movement_type?: string;
          p_page?: number;
          p_page_size?: number;
        };
        Returns: Array<{
          id: string;
          business_id: string;
          product_id: string;
          product_name: string;
          product_sku: string | null;
          movement_type: Database['public']['Enums']['stock_movement_type'];
          quantity: number;
          previous_balance: number;
          new_balance: number;
          reason: string;
          created_by: string | null;
          responsible_name: string;
          created_at: string;
          total_count: number;
        }>;
      };
      record_inventory_movement: {
        Args: {
          p_business_id: string;
          p_product_id: string;
          p_movement_type: Database['public']['Enums']['stock_movement_type'];
          p_quantity: number;
          p_reason: string;
          p_idempotency_key: string;
        };
        Returns: Array<{
          id: string;
          business_id: string;
          product_id: string;
          product_name: string;
          product_sku: string | null;
          movement_type: Database['public']['Enums']['stock_movement_type'];
          quantity: number;
          previous_balance: number;
          new_balance: number;
          reason: string;
          created_by: string | null;
          responsible_name: string;
          created_at: string;
          was_duplicate: boolean;
        }>;
      };
      create_product_with_initial_stock: {
        Args: {
          p_business_id: string;
          p_name: string;
          p_description?: string | null;
          p_category_id?: string | null;
          p_sku?: string | null;
          p_barcode?: string | null;
          p_price_cents?: number;
          p_cost_cents?: number | null;
          p_track_inventory?: boolean;
          p_min_stock_quantity?: number;
          p_initial_stock?: number;
          p_idempotency_key?: string | null;
        };
        Returns: Array<{
          id: string;
          business_id: string;
          category_id: string | null;
          category_name: string | null;
          sku: string | null;
          barcode: string | null;
          name: string;
          description: string | null;
          price_cents: number;
          cost_cents: number | null;
          track_inventory: boolean;
          stock_quantity: number;
          min_stock_quantity: number;
          is_active: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        }>;
      };
      create_appointment_atomic: {
        Args: {
          p_business_id: string;
          p_customer_id: string;
          p_professional_id: string;
          p_service_ids: string[];
          p_starts_at: string;
          p_duration_override?: number | null;
          p_pet_id?: string | null;
          p_vehicle_id?: string | null;
          p_notes?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      reschedule_appointment_atomic: {
        Args: {
          p_business_id: string;
          p_appointment_id: string;
          p_professional_id: string;
          p_starts_at: string;
          p_duration_minutes?: number | null;
          p_notes?: string | null;
        };
        Returns: undefined;
      };
      change_appointment_status: {
        Args: {
          p_business_id: string;
          p_appointment_id: string;
          p_new_status: Database['public']['Enums']['appointment_status'];
          p_reason?: string | null;
          p_payment_method?: Database['public']['Enums']['payment_method'] | null;
        };
        Returns: undefined;
      };
      create_product_variant_with_initial_stock: {
        Args: {
          p_business_id: string;
          p_product_id: string;
          p_label: string;
          p_size?: string | null;
          p_color?: string | null;
          p_model?: string | null;
          p_sku?: string | null;
          p_barcode?: string | null;
          p_price_override_cents?: number | null;
          p_min_stock_quantity?: number;
          p_initial_stock?: number;
          p_idempotency_key?: string | null;
        };
        Returns: Array<{
          id: string;
          business_id: string;
          product_id: string;
          label: string;
          size: string | null;
          color: string | null;
          model: string | null;
          sku: string | null;
          barcode: string | null;
          price_override_cents: number | null;
          stock_quantity: number;
          min_stock_quantity: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        }>;
      };
      record_variant_inventory_movement: {
        Args: {
          p_business_id: string;
          p_variant_id: string;
          p_movement_type: Database['public']['Enums']['stock_movement_type'];
          p_quantity: number;
          p_reason: string;
          p_idempotency_key: string;
        };
        Returns: number;
      };
      create_sale_atomic: {
        Args: {
          p_business_id: string;
          p_customer_id: string | null;
          p_payment_method: Database['public']['Enums']['payment_method'];
          p_discount_cents: number;
          p_notes: string | null;
          p_items: Json;
          p_idempotency_key: string;
        };
        Returns: string;
      };
      cancel_sale_atomic: {
        Args: {
          p_business_id: string;
          p_sale_id: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      create_work_order_atomic: {
        Args: {
          p_business_id: string;
          p_customer_id: string;
          p_vehicle_id: string;
          p_professional_id?: string | null;
          p_reported_issue: string;
          p_estimated_delivery_at?: string | null;
          p_discount_cents?: number;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      add_work_order_item_atomic: {
        Args: {
          p_business_id: string;
          p_work_order_id: string;
          p_item_type: string;
          p_service_id?: string | null;
          p_product_id?: string | null;
          p_quantity?: number;
          p_description?: string | null;
        };
        Returns: string;
      };
      remove_work_order_item_atomic: {
        Args: {
          p_business_id: string;
          p_work_order_id: string;
          p_item_id: string;
        };
        Returns: undefined;
      };
      change_work_order_status: {
        Args: {
          p_business_id: string;
          p_work_order_id: string;
          p_new_status: Database['public']['Enums']['work_order_status'];
          p_reason?: string | null;
          p_payment_method?: Database['public']['Enums']['payment_method'] | null;
          p_diagnosis_notes?: string | null;
        };
        Returns: undefined;
      };
      create_food_order_atomic: {
        Args: {
          p_business_id: string;
          p_mode: Database['public']['Enums']['food_order_mode'];
          p_customer_id?: string | null;
          p_table_id?: string | null;
          p_payment_method?: Database['public']['Enums']['payment_method'] | null;
          p_discount_cents?: number;
          p_notes?: string | null;
          p_items: Json;
          p_idempotency_key: string;
        };
        Returns: string;
      };
      change_food_order_status: {
        Args: {
          p_business_id: string;
          p_order_id: string;
          p_new_status: Database['public']['Enums']['food_order_status'];
          p_reason?: string | null;
          p_payment_method?: Database['public']['Enums']['payment_method'] | null;
        };
        Returns: undefined;
      };
      get_business_dashboard_summary: {
        Args: {
          p_business_id: string;
          p_start_date: string;
          p_end_date: string;
          p_timezone?: string | null;
        };
        Returns: Json;
      };
      get_business_operational_alerts: {
        Args: {
          p_business_id: string;
          p_timezone?: string | null;
        };
        Returns: Json;
      };
      get_business_audit_logs: {
        Args: {
          p_business_id: string;
          p_action?: string | null;
          p_entity_type?: string | null;
          p_start_date?: string | null;
          p_end_date?: string | null;
          p_page?: number;
          p_page_size?: number;
        };
        Returns: Array<{
          id: string;
          business_id: string;
          actor_id: string | null;
          actor_name: string;
          action: string;
          entity_type: string;
          entity_id: string | null;
          metadata: Json;
          created_at: string;
          total_count: number;
        }>;
      };
      log_report_export_audit: {
        Args: {
          p_business_id: string;
          p_report_key: string;
          p_format: string;
          p_start_date: string;
          p_end_date: string;
          p_row_count: number;
        };
        Returns: undefined;
      };
      get_business_report_data: {
        Args: {
          p_business_id: string;
          p_report_key: string;
          p_start_date: string;
          p_end_date: string;
          p_timezone?: string | null;
          p_status?: string | null;
          p_category_id?: string | null;
          p_product_id?: string | null;
          p_service_id?: string | null;
          p_customer_id?: string | null;
          p_professional_id?: string | null;
          p_payment_method?: string | null;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Json;
      };
    };
    Enums: {
      internal_segment_group: 'A' | 'B' | 'C' | 'D';
      business_role: 'owner' | 'manager' | 'staff';
      subscription_status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'paused';
      transaction_type: 'income' | 'expense';
      catalog_category_scope: 'service' | 'product' | 'both';
      stock_movement_type: 'in' | 'out' | 'adjustment';
      payment_method: 'cash' | 'pix' | 'debit_card' | 'credit_card' | 'other';
      appointment_status: 'scheduled' | 'confirmed' | 'in_progress' | 'completed' | 'canceled' | 'no_show';
      sale_status: 'completed' | 'canceled';
      work_order_status: 'open' | 'evaluating' | 'awaiting_approval' | 'awaiting_parts' | 'in_progress' | 'completed' | 'delivered' | 'canceled';
      food_order_status: 'received' | 'confirmed' | 'preparing' | 'ready' | 'out_for_delivery' | 'completed' | 'canceled';
      food_order_mode: 'dine_in' | 'pickup' | 'delivery';
      dining_table_status: 'available' | 'occupied' | 'reserved';
      product_modifier_type: 'size' | 'flavor' | 'crust' | 'addon' | 'combo';
    };
    CompositeTypes: Record<string, never>;
  };
}
