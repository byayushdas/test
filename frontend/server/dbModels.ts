import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '../lib/supabaseServer';
import type {
  Database,
  TableInsert,
  TableName,
  TableRow,
  TableUpdate,
  UserRole,
  ViewRow,
} from '../types/database';

export interface ServerListOptions {
  select?: string;
  limit?: number;
  offset?: number;
  orderBy?: string;
  ascending?: boolean;
}

function createServerTableModel<T extends TableName>(table: T) {
  const from = (client: SupabaseClient<Database> = supabaseAdmin) => client.from(table) as any;

  return {
    table,

    query(client: SupabaseClient<Database> = supabaseAdmin) {
      return client.from(table);
    },

    async findById(
      id: string,
      select = '*',
      client: SupabaseClient<Database> = supabaseAdmin
    ): Promise<TableRow<T> | null> {
      const { data, error } = await from(client).select(select).eq('id', id).maybeSingle();
      if (error) throw error;
      return data as TableRow<T> | null;
    },

    async findAll(
      options: ServerListOptions = {},
      client: SupabaseClient<Database> = supabaseAdmin
    ): Promise<TableRow<T>[]> {
      const {
        select = '*',
        limit = 50,
        offset = 0,
        orderBy = 'created_at',
        ascending = false,
      } = options;

      const { data, error } = await from(client)
        .select(select)
        .order(orderBy, { ascending })
        .range(offset, offset + limit - 1);

      if (error) throw error;
      return (data || []) as TableRow<T>[];
    },

    async create(
      payload: TableInsert<T>,
      client: SupabaseClient<Database> = supabaseAdmin
    ): Promise<TableRow<T>> {
      const { data, error } = await from(client).insert(payload).select('*').single();
      if (error) throw error;
      return data as TableRow<T>;
    },

    async updateById(
      id: string,
      payload: TableUpdate<T>,
      client: SupabaseClient<Database> = supabaseAdmin
    ): Promise<TableRow<T>> {
      const { data, error } = await from(client).update(payload).eq('id', id).select('*').single();
      if (error) throw error;
      return data as TableRow<T>;
    },

    async deleteById(id: string, client: SupabaseClient<Database> = supabaseAdmin): Promise<void> {
      const { error } = await from(client).delete().eq('id', id);
      if (error) throw error;
    },
  };
}

type RoleProfileTable =
  | 'farmer_profiles'
  | 'processor_profiles'
  | 'distributor_profiles'
  | 'retailer_profiles';

function createRoleProfileRepo<T extends RoleProfileTable>(table: T) {
  const base = createServerTableModel(table);
  return {
    ...base,
    async findByUserId(userId: string): Promise<TableRow<T> | null> {
      const { data, error } = await (supabaseAdmin.from(table) as any)
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data as TableRow<T> | null;
    },
    async upsertByUserId(payload: TableInsert<T>): Promise<TableRow<T>> {
      const { data, error } = await (supabaseAdmin.from(table) as any)
        .upsert(payload, { onConflict: 'user_id' })
        .select('*')
        .single();
      if (error) throw error;
      return data as TableRow<T>;
    },
  };
}

export const ProfileRepo = {
  ...createServerTableModel('profiles'),
  async findByEmail(email: string): Promise<TableRow<'profiles'> | null> {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('email', email.trim().toLowerCase())
      .maybeSingle();
    if (error) throw error;
    return data;
  },
  async findByUniqueId(uniqueId: string): Promise<TableRow<'profiles'> | null> {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('unique_id', uniqueId)
      .maybeSingle();
    if (error) throw error;
    return data;
  },
};

export const PublicProfileRepo = {
  async findById(id: string): Promise<ViewRow<'public_profiles'> | null> {
    const { data, error } = await supabaseAdmin
      .from('public_profiles')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data;
  },
  async findByRole(role: UserRole): Promise<ViewRow<'public_profiles'>[]> {
    const { data, error } = await supabaseAdmin
      .from('public_profiles')
      .select('*')
      .eq('role', role);
    if (error) throw error;
    return data || [];
  },
};

export const FarmerProfileRepo = createRoleProfileRepo('farmer_profiles');
export const ProcessorProfileRepo = createRoleProfileRepo('processor_profiles');
export const DistributorProfileRepo = createRoleProfileRepo('distributor_profiles');
export const RetailerProfileRepo = createRoleProfileRepo('retailer_profiles');

export const KycRecordRepo = {
  ...createServerTableModel('kyc_records'),
  async findLatestByUserId(userId: string): Promise<TableRow<'kyc_records'> | null> {
    const { data, error } = await supabaseAdmin
      .from('kyc_records')
      .select('*')
      .eq('user_id', userId)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data;
  },
};

export const BankAccountRepo = {
  ...createServerTableModel('bank_accounts'),
  async findByUserId(userId: string): Promise<TableRow<'bank_accounts'>[]> {
    const { data, error } = await supabaseAdmin
      .from('bank_accounts')
      .select('*')
      .eq('user_id', userId)
      .order('is_primary', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },
};

export const ProductRepo = {
  ...createServerTableModel('products'),
  async findByCategory(category: string): Promise<TableRow<'products'>[]> {
    const { data, error } = await supabaseAdmin
      .from('products')
      .select('*')
      .eq('category', category)
      .order('product_name', { ascending: true });
    if (error) throw error;
    return data || [];
  },
};

export const BatchRepo = createServerTableModel('batches');

export const BatchLineageRepo = {
  ...createServerTableModel('batch_lineage'),
  async findParentsByChild(childBatchId: string): Promise<TableRow<'batch_lineage'>[]> {
    const { data, error } = await supabaseAdmin
      .from('batch_lineage')
      .select('*')
      .eq('child_batch_id', childBatchId)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data || [];
  },
  async findChildrenByParent(parentBatchId: string): Promise<TableRow<'batch_lineage'>[]> {
    const { data, error } = await supabaseAdmin
      .from('batch_lineage')
      .select('*')
      .eq('parent_batch_id', parentBatchId)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data || [];
  },
};

export const BatchEventRepo = {
  ...createServerTableModel('batch_events'),
  async findByBatchId(batchId: string): Promise<TableRow<'batch_events'>[]> {
    const { data, error } = await supabaseAdmin
      .from('batch_events')
      .select('*')
      .eq('batch_id', batchId)
      .order('event_timestamp', { ascending: false });
    if (error) throw error;
    return data || [];
  },
};

export const ProcessingRecordRepo = {
  ...createServerTableModel('processing_records'),
  async findByProcessorId(processorId: string): Promise<TableRow<'processing_records'>[]> {
    const { data, error } = await supabaseAdmin
      .from('processing_records')
      .select('*')
      .eq('processor_id', processorId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },
};

export const OrderRepo = createServerTableModel('orders');
export const OrderItemRepo = createServerTableModel('order_items');
export const ShipmentRepo = createServerTableModel('shipments');
export const ShipmentItemRepo = createServerTableModel('shipment_items');

export const OrderStatusHistoryRepo = {
  ...createServerTableModel('order_status_history'),
  async findByOrderId(orderId: string): Promise<TableRow<'order_status_history'>[]> {
    const { data, error } = await supabaseAdmin
      .from('order_status_history')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },
};

export const PaymentRepo = {
  ...createServerTableModel('payments'),
  async findByOrderId(orderId: string): Promise<TableRow<'payments'>[]> {
    const { data, error } = await supabaseAdmin
      .from('payments')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },
};

export const FinancialTransactionRepo = {
  ...createServerTableModel('financial_transactions'),
  async findByOrderId(orderId: string): Promise<TableRow<'financial_transactions'>[]> {
    const { data, error } = await supabaseAdmin
      .from('financial_transactions')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },
};

export const RatingRepo = {
  ...createServerTableModel('ratings'),
  async findByRevieweeId(revieweeId: string): Promise<TableRow<'ratings'>[]> {
    const { data, error } = await supabaseAdmin
      .from('ratings')
      .select('*')
      .eq('reviewee_id', revieweeId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },
  async findByOrderId(orderId: string): Promise<TableRow<'ratings'>[]> {
    const { data, error } = await supabaseAdmin
      .from('ratings')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },
};

export const MessageRepo = {
  ...createServerTableModel('messages'),
  async findConversation(userAId: string, userBId: string): Promise<TableRow<'messages'>[]> {
    const { data, error } = await supabaseAdmin
      .from('messages')
      .select('*')
      .or(
        `and(sender_id.eq.${userAId},receiver_id.eq.${userBId}),and(sender_id.eq.${userBId},receiver_id.eq.${userAId})`
      )
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data || [];
  },
};

export const NotificationRepo = {
  ...createServerTableModel('notifications'),
  async findByUserId(userId: string): Promise<TableRow<'notifications'>[]> {
    const { data, error } = await supabaseAdmin
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },
  async markAllAsRead(userId: string): Promise<void> {
    const { error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);
    if (error) throw error;
  },
};
