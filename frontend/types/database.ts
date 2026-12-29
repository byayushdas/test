export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'FARMER' | 'PROCESSOR' | 'DISTRIBUTOR' | 'RETAILER' | 'ADMIN';
export type SupplyChainStage = 'FARMER' | 'PROCESSOR' | 'DISTRIBUTOR' | 'RETAILER';
export type KycStatus = 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';
export type BatchStatus =
  | 'UNLISTED'
  | 'LISTED'
  | 'IN_STOCK'
  | 'DISPATCHED'
  | 'SOLD'
  | 'ARCHIVED'
  | 'MERGED';
export type BatchType = 'ORIGINAL' | 'MERGED';
export type BatchEventType =
  | 'CREATED'
  | 'LISTED'
  | 'UNLISTED'
  | 'OWNERSHIP_TRANSFERRED'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'PROCESSED'
  | 'MERGED'
  | 'SHIPMENT_GROUPED'
  | 'SOLD'
  | 'ARCHIVED'
  | 'UPDATED';
export type ShipmentGroupStatus =
  | 'CREATED'
  | 'DISPATCHED'
  | 'PARTIALLY_RECEIVED'
  | 'DELIVERED'
  | 'CANCELLED';
export type ShipmentItemReceiptStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';
export type ProcessingStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type DeliveryStatus =
  | 'PENDING_SELLER_ACCEPTANCE'
  | 'ACCEPTED'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'REJECTED'
  | 'CANCELLED';
export type EscrowStatus = 'PENDING' | 'LOCKED' | 'RELEASED' | 'REFUNDED';
export type PaymentStatus =
  | 'CREATED'
  | 'PENDING'
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'FAILED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'
  | 'CANCELLED';
export type FinancialTransactionType =
  | 'DEBIT'
  | 'CREDIT'
  | 'ESCROW_HOLD'
  | 'ESCROW_RELEASE'
  | 'DEBIT_HOLD'
  | 'FARMER_PAYMENT'
  | 'REFUND';
export type FinancialTransactionStatus = 'PENDING' | 'COMPLETED' | 'FAILED';
export type NotificationType =
  | 'ORDER_REQUEST'
  | 'ORDER_UPDATE'
  | 'PAYMENT'
  | 'DELIVERY'
  | 'SYSTEM';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          name: string;
          email: string | null;
          role: UserRole;
          unique_id: string | null;
          profile_photo_url: string | null;
          profile_photo_size_bytes: number | null;
          average_rating: number;
          review_count: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          name?: string;
          email?: string | null;
          role?: UserRole;
          unique_id?: string | null;
          profile_photo_url?: string | null;
          profile_photo_size_bytes?: number | null;
          average_rating?: number;
          review_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          email?: string | null;
          role?: UserRole;
          unique_id?: string | null;
          profile_photo_url?: string | null;
          profile_photo_size_bytes?: number | null;
          average_rating?: number;
          review_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      farmer_profiles: {
        Row: {
          id: string;
          user_id: string;
          farm_name: string | null;
          farm_location: string | null;
          formatted_address: string | null;
          google_place_id: string | null;
          latitude: number | null;
          longitude: number | null;
          total_land_area: number | null;
          main_cultivated_crops: string[];
          farming_practice: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          farm_name?: string | null;
          farm_location?: string | null;
          formatted_address?: string | null;
          google_place_id?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          total_land_area?: number | null;
          main_cultivated_crops?: string[];
          farming_practice?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          farm_name?: string | null;
          farm_location?: string | null;
          formatted_address?: string | null;
          google_place_id?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          total_land_area?: number | null;
          main_cultivated_crops?: string[];
          farming_practice?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'farmer_profiles_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      processor_profiles: {
        Row: {
          id: string;
          user_id: string;
          facility_name: string | null;
          facility_location: string | null;
          formatted_address: string | null;
          google_place_id: string | null;
          latitude: number | null;
          longitude: number | null;
          processing_capacity: number | null;
          main_processed_products: string | null;
          compliance_standards: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          facility_name?: string | null;
          facility_location?: string | null;
          formatted_address?: string | null;
          google_place_id?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          processing_capacity?: number | null;
          main_processed_products?: string | null;
          compliance_standards?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          facility_name?: string | null;
          facility_location?: string | null;
          formatted_address?: string | null;
          google_place_id?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          processing_capacity?: number | null;
          main_processed_products?: string | null;
          compliance_standards?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'processor_profiles_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      distributor_profiles: {
        Row: {
          id: string;
          user_id: string;
          company_name: string | null;
          location: string | null;
          formatted_address: string | null;
          google_place_id: string | null;
          latitude: number | null;
          longitude: number | null;
          storage_capacity: number | null;
          operating_facilities: string | null;
          transport_fleet: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          company_name?: string | null;
          location?: string | null;
          formatted_address?: string | null;
          google_place_id?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          storage_capacity?: number | null;
          operating_facilities?: string | null;
          transport_fleet?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          company_name?: string | null;
          location?: string | null;
          formatted_address?: string | null;
          google_place_id?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          storage_capacity?: number | null;
          operating_facilities?: string | null;
          transport_fleet?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'distributor_profiles_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      retailer_profiles: {
        Row: {
          id: string;
          user_id: string;
          store_name: string | null;
          store_location: string | null;
          formatted_address: string | null;
          google_place_id: string | null;
          latitude: number | null;
          longitude: number | null;
          shelf_capacity: number | null;
          store_type_focus: string | null;
          employee_count: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          store_name?: string | null;
          store_location?: string | null;
          formatted_address?: string | null;
          google_place_id?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          shelf_capacity?: number | null;
          store_type_focus?: string | null;
          employee_count?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          store_name?: string | null;
          store_location?: string | null;
          formatted_address?: string | null;
          google_place_id?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          shelf_capacity?: number | null;
          store_type_focus?: string | null;
          employee_count?: number | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'retailer_profiles_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      kyc_records: {
        Row: {
          id: string;
          user_id: string;
          aadhaar_number_encrypted: string | null;
          aadhaar_last4: string | null;
          aadhaar_pdf_path: string | null;
          aadhaar_pdf_size_bytes: number | null;
          kyc_status: KycStatus;
          rejection_reason: string | null;
          submitted_at: string;
          verification_date: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          aadhaar_number_encrypted?: string | null;
          aadhaar_last4?: string | null;
          aadhaar_pdf_path?: string | null;
          aadhaar_pdf_size_bytes?: number | null;
          kyc_status?: KycStatus;
          rejection_reason?: string | null;
          submitted_at?: string;
          verification_date?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          aadhaar_number_encrypted?: string | null;
          aadhaar_last4?: string | null;
          aadhaar_pdf_path?: string | null;
          aadhaar_pdf_size_bytes?: number | null;
          kyc_status?: KycStatus;
          rejection_reason?: string | null;
          submitted_at?: string;
          verification_date?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'kyc_records_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      bank_accounts: {
        Row: {
          id: string;
          user_id: string;
          bank_name: string | null;
          account_holder_name: string | null;
          account_number_encrypted: string | null;
          ifsc_code: string | null;
          branch_code: string | null;
          branch_location: string | null;
          is_primary: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          bank_name?: string | null;
          account_holder_name?: string | null;
          account_number_encrypted?: string | null;
          ifsc_code?: string | null;
          branch_code?: string | null;
          branch_location?: string | null;
          is_primary?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          bank_name?: string | null;
          account_holder_name?: string | null;
          account_number_encrypted?: string | null;
          ifsc_code?: string | null;
          branch_code?: string | null;
          branch_location?: string | null;
          is_primary?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'bank_accounts_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      products: {
        Row: {
          id: string;
          product_name: string;
          category: string;
          description: string | null;
          unit: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          product_name: string;
          category: string;
          description?: string | null;
          unit?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          product_name?: string;
          category?: string;
          description?: string | null;
          unit?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      batches: {
        Row: {
          id: string;
          batch_code: string;
          product_id: string;
          current_owner_id: string;
          origin_farmer_id: string | null;
          origin_farm_location: string | null;
          crop_variety: string | null;
          cultivation_date: string | null;
          quality_grade: string | null;
          certification_details: Json;
          batch_type: BatchType;
          stage: SupplyChainStage;
          quantity: number;
          original_quantity: number | null;
          remaining_quantity: number;
          price_per_unit: number;
          harvest_date: string | null;
          status: BatchStatus;
          image_path: string | null;
          qr_code_path: string | null;
          trace_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          batch_code?: string;
          product_id: string;
          current_owner_id: string;
          origin_farmer_id?: string | null;
          origin_farm_location?: string | null;
          crop_variety?: string | null;
          cultivation_date?: string | null;
          quality_grade?: string | null;
          certification_details?: Json;
          batch_type?: BatchType;
          stage: SupplyChainStage;
          quantity: number;
          original_quantity?: number | null;
          remaining_quantity: number;
          price_per_unit?: number;
          harvest_date?: string | null;
          status?: BatchStatus;
          image_path?: string | null;
          qr_code_path?: string | null;
          trace_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          batch_code?: string;
          product_id?: string;
          current_owner_id?: string;
          origin_farmer_id?: string | null;
          origin_farm_location?: string | null;
          crop_variety?: string | null;
          cultivation_date?: string | null;
          quality_grade?: string | null;
          certification_details?: Json;
          batch_type?: BatchType;
          stage?: SupplyChainStage;
          quantity?: number;
          original_quantity?: number | null;
          remaining_quantity?: number;
          price_per_unit?: number;
          harvest_date?: string | null;
          status?: BatchStatus;
          image_path?: string | null;
          qr_code_path?: string | null;
          trace_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'batches_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'batches_current_owner_id_fkey';
            columns: ['current_owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'batches_origin_farmer_id_fkey';
            columns: ['origin_farmer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      batch_lineage: {
        Row: {
          id: string;
          parent_batch_id: string;
          child_batch_id: string;
          quantity_used: number;
          transformation_type: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          parent_batch_id: string;
          child_batch_id: string;
          quantity_used: number;
          transformation_type?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          parent_batch_id?: string;
          child_batch_id?: string;
          quantity_used?: number;
          transformation_type?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'batch_lineage_parent_batch_id_fkey';
            columns: ['parent_batch_id'];
            isOneToOne: false;
            referencedRelation: 'batches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'batch_lineage_child_batch_id_fkey';
            columns: ['child_batch_id'];
            isOneToOne: false;
            referencedRelation: 'batches';
            referencedColumns: ['id'];
          }
        ];
      };
      batch_events: {
        Row: {
          id: string;
          batch_id: string;
          sender_id: string | null;
          receiver_id: string | null;
          actor_role: string | null;
          location: string | null;
          quantity_transferred: number | null;
          order_id: string | null;
          shipment_id: string | null;
          event_type: BatchEventType;
          event_details: Json;
          event_timestamp: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          batch_id: string;
          sender_id?: string | null;
          receiver_id?: string | null;
          actor_role?: string | null;
          location?: string | null;
          quantity_transferred?: number | null;
          order_id?: string | null;
          shipment_id?: string | null;
          event_type: BatchEventType;
          event_details?: Json;
          event_timestamp?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          batch_id?: string;
          sender_id?: string | null;
          receiver_id?: string | null;
          actor_role?: string | null;
          location?: string | null;
          quantity_transferred?: number | null;
          order_id?: string | null;
          shipment_id?: string | null;
          event_type?: BatchEventType;
          event_details?: Json;
          event_timestamp?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'batch_events_batch_id_fkey';
            columns: ['batch_id'];
            isOneToOne: false;
            referencedRelation: 'batches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'batch_events_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'batch_events_receiver_id_fkey';
            columns: ['receiver_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      processing_records: {
        Row: {
          id: string;
          processor_id: string;
          actor_role: string;
          output_batch_id: string;
          input_quantity: number | null;
          processing_quantity: number;
          processing_loss: number;
          transformation_notes: string | null;
          processing_status: ProcessingStatus;
          processing_date: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          processor_id: string;
          actor_role?: string;
          output_batch_id: string;
          input_quantity?: number | null;
          processing_quantity: number;
          processing_loss?: number;
          transformation_notes?: string | null;
          processing_status?: ProcessingStatus;
          processing_date?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          processor_id?: string;
          actor_role?: string;
          output_batch_id?: string;
          input_quantity?: number | null;
          processing_quantity?: number;
          processing_loss?: number;
          transformation_notes?: string | null;
          processing_status?: ProcessingStatus;
          processing_date?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'processing_records_processor_id_fkey';
            columns: ['processor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'processing_records_output_batch_id_fkey';
            columns: ['output_batch_id'];
            isOneToOne: false;
            referencedRelation: 'batches';
            referencedColumns: ['id'];
          }
        ];
      };
      shipments: {
        Row: {
          id: string;
          shipment_code: string;
          distributor_id: string;
          retailer_id: string;
          total_quantity: number;
          status: ShipmentGroupStatus;
          qr_code_path: string | null;
          trace_url: string | null;
          destination_address: string | null;
          dispatched_at: string | null;
          delivered_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          shipment_code?: string;
          distributor_id: string;
          retailer_id: string;
          total_quantity?: number;
          status?: ShipmentGroupStatus;
          qr_code_path?: string | null;
          trace_url?: string | null;
          destination_address?: string | null;
          dispatched_at?: string | null;
          delivered_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          shipment_code?: string;
          distributor_id?: string;
          retailer_id?: string;
          total_quantity?: number;
          status?: ShipmentGroupStatus;
          qr_code_path?: string | null;
          trace_url?: string | null;
          destination_address?: string | null;
          dispatched_at?: string | null;
          delivered_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shipments_distributor_id_fkey';
            columns: ['distributor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shipments_retailer_id_fkey';
            columns: ['retailer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      shipment_items: {
        Row: {
          id: string;
          shipment_id: string;
          batch_id: string;
          order_id: string | null;
          quantity: number;
          receipt_status: ShipmentItemReceiptStatus;
          rejection_reason: string | null;
          received_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          shipment_id: string;
          batch_id: string;
          order_id?: string | null;
          quantity: number;
          receipt_status?: ShipmentItemReceiptStatus;
          rejection_reason?: string | null;
          received_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          shipment_id?: string;
          batch_id?: string;
          order_id?: string | null;
          quantity?: number;
          receipt_status?: ShipmentItemReceiptStatus;
          rejection_reason?: string | null;
          received_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shipment_items_shipment_id_fkey';
            columns: ['shipment_id'];
            isOneToOne: false;
            referencedRelation: 'shipments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shipment_items_batch_id_fkey';
            columns: ['batch_id'];
            isOneToOne: false;
            referencedRelation: 'batches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shipment_items_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          }
        ];
      };
      orders: {
        Row: {
          id: string;
          order_number: string;
          buyer_id: string;
          seller_id: string;
          total_amount: number;
          delivery_address: string | null;
          delivery_date: string | null;
          delivery_status: DeliveryStatus;
          escrow_status: EscrowStatus;
          payment_mode: string | null;
          rejection_reason: string | null;
          dispatched_at: string | null;
          delivered_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          order_number?: string;
          buyer_id: string;
          seller_id: string;
          total_amount?: number;
          delivery_address?: string | null;
          delivery_date?: string | null;
          delivery_status?: DeliveryStatus;
          escrow_status?: EscrowStatus;
          payment_mode?: string | null;
          rejection_reason?: string | null;
          dispatched_at?: string | null;
          delivered_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          order_number?: string;
          buyer_id?: string;
          seller_id?: string;
          total_amount?: number;
          delivery_address?: string | null;
          delivery_date?: string | null;
          delivery_status?: DeliveryStatus;
          escrow_status?: EscrowStatus;
          payment_mode?: string | null;
          rejection_reason?: string | null;
          dispatched_at?: string | null;
          delivered_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'orders_buyer_id_fkey';
            columns: ['buyer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_seller_id_fkey';
            columns: ['seller_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      order_items: {
        Row: {
          id: string;
          order_id: string;
          batch_id: string;
          quantity: number;
          price_per_unit: number;
          subtotal: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          order_id: string;
          batch_id: string;
          quantity: number;
          price_per_unit: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          order_id?: string;
          batch_id?: string;
          quantity?: number;
          price_per_unit?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'order_items_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_items_batch_id_fkey';
            columns: ['batch_id'];
            isOneToOne: false;
            referencedRelation: 'batches';
            referencedColumns: ['id'];
          }
        ];
      };
      order_status_history: {
        Row: {
          id: string;
          order_id: string;
          previous_status: string | null;
          new_status: DeliveryStatus;
          changed_by: string | null;
          remarks: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          order_id: string;
          previous_status?: string | null;
          new_status: DeliveryStatus;
          changed_by?: string | null;
          remarks?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          order_id?: string;
          previous_status?: string | null;
          new_status?: DeliveryStatus;
          changed_by?: string | null;
          remarks?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'order_status_history_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_status_history_changed_by_fkey';
            columns: ['changed_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      payments: {
        Row: {
          id: string;
          order_id: string;
          payer_id: string;
          amount: number;
          payment_gateway: string;
          gateway_payment_id: string | null;
          gateway_order_id: string | null;
          gateway_refund_id: string | null;
          payment_status: PaymentStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          order_id: string;
          payer_id: string;
          amount: number;
          payment_gateway?: string;
          gateway_payment_id?: string | null;
          gateway_order_id?: string | null;
          gateway_refund_id?: string | null;
          payment_status?: PaymentStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          order_id?: string;
          payer_id?: string;
          amount?: number;
          payment_gateway?: string;
          gateway_payment_id?: string | null;
          gateway_order_id?: string | null;
          gateway_refund_id?: string | null;
          payment_status?: PaymentStatus;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'payments_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payments_payer_id_fkey';
            columns: ['payer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      financial_transactions: {
        Row: {
          id: string;
          user_id: string;
          order_id: string | null;
          payment_id: string | null;
          transaction_id: string;
          amount: number;
          transaction_type: FinancialTransactionType;
          status: FinancialTransactionStatus;
          description: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          order_id?: string | null;
          payment_id?: string | null;
          transaction_id?: string;
          amount: number;
          transaction_type: FinancialTransactionType;
          status?: FinancialTransactionStatus;
          description?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          order_id?: string | null;
          payment_id?: string | null;
          transaction_id?: string;
          amount?: number;
          transaction_type?: FinancialTransactionType;
          status?: FinancialTransactionStatus;
          description?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'financial_transactions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'financial_transactions_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'financial_transactions_payment_id_fkey';
            columns: ['payment_id'];
            isOneToOne: false;
            referencedRelation: 'payments';
            referencedColumns: ['id'];
          }
        ];
      };
      ratings: {
        Row: {
          id: string;
          reviewer_id: string;
          reviewee_id: string;
          order_id: string;
          value: number;
          comment: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          reviewer_id: string;
          reviewee_id: string;
          order_id: string;
          value: number;
          comment?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          reviewer_id?: string;
          reviewee_id?: string;
          order_id?: string;
          value?: number;
          comment?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ratings_reviewer_id_fkey';
            columns: ['reviewer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ratings_reviewee_id_fkey';
            columns: ['reviewee_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ratings_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          }
        ];
      };
      messages: {
        Row: {
          id: string;
          sender_id: string;
          receiver_id: string;
          content: string;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          sender_id: string;
          receiver_id: string;
          content: string;
          is_read?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          sender_id?: string;
          receiver_id?: string;
          content?: string;
          is_read?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'messages_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_receiver_id_fkey';
            columns: ['receiver_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          message: string;
          type: NotificationType;
          is_read: boolean;
          link: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          message: string;
          type?: NotificationType;
          is_read?: boolean;
          link?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          message?: string;
          type?: NotificationType;
          is_read?: boolean;
          link?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          }
        ];
      };
    };
    Views: {
      public_profiles: {
        Row: {
          id: string;
          name: string;
          role: UserRole;
          unique_id: string | null;
          profile_photo_url: string | null;
          average_rating: number;
          review_count: number;
        };
        Relationships: [];
      };
    };
    Functions: {
      current_user_role: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type TableName = keyof Database['public']['Tables'];
export type ViewName = keyof Database['public']['Views'];
export type TableRow<T extends TableName> = Database['public']['Tables'][T]['Row'];
export type TableInsert<T extends TableName> = Database['public']['Tables'][T]['Insert'];
export type TableUpdate<T extends TableName> = Database['public']['Tables'][T]['Update'];
export type ViewRow<V extends ViewName> = Database['public']['Views'][V]['Row'];
