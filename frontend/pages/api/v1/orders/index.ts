import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { formatOrder, resolveUser } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const userId = req.query.userId as string | undefined;
    if (!userId) return res.status(400).json({ success: false, message: 'userId required' });

    const user = await resolveUser(userId);
    if (!user) return res.json({ success: true, data: [] });

    const { data, error } = await supabaseAdmin
      .from('orders')
      .select(
        `
        *,
        buyer:profiles!orders_buyer_id_fkey(id, name, role, unique_id),
        seller:profiles!orders_seller_id_fkey(id, name, role, unique_id),
        items:order_items(*, batch:batches(*, product:products(*))),
        payments(*)
        `
      )
      .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return res.json({ success: true, data: (data || []).map(formatOrder) });
  } catch (err) {
    console.error('GET /api/v1/orders error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
