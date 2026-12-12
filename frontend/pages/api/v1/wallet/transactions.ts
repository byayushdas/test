import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { resolveUser } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const userId = req.query.userId as string | undefined;
    if (!userId) return res.status(400).json({ success: false, message: 'userId required' });

    const user = await resolveUser(userId);
    if (!user) return res.json({ success: true, data: [] });

    const { data: txs, error } = await supabaseAdmin
      .from('financial_transactions')
      .select(
        `
        *,
        order:orders(id, order_number, created_at),
        payment:payments(*)
        `
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const formatted = (txs || []).map((tx: any) => {
      const order = tx.order || null;
      const payment = tx.payment || null;
      let razorpayData: any = null;

      if (payment) {
        const createdAtUnix = Math.floor(new Date(payment.created_at).getTime() / 1000);
        if (tx.transaction_type === 'REFUND' && payment.gateway_refund_id) {
          razorpayData = {
            id: payment.gateway_refund_id,
            method: 'upi',
            status: 'processed',
            created_at: createdAtUnix,
          };
        } else if (payment.gateway_payment_id) {
          razorpayData = {
            id: payment.gateway_payment_id,
            method: 'upi',
            status: String(payment.payment_status || '').toLowerCase(),
            created_at: createdAtUnix,
          };
        }
      }

      return {
        _id: tx.id,
        id: tx.id,
        userId: tx.user_id,
        transactionId: tx.transaction_id,
        orderId: order?.order_number || tx.order_id || '',
        amount: Number(tx.amount),
        type: tx.transaction_type,
        status: tx.status,
        description: tx.description,
        timestamp: tx.created_at,
        razorpayData,
      };
    });

    return res.json({ success: true, data: formatted });
  } catch (err) {
    console.error('GET /api/v1/wallet/transactions error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
