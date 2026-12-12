import type { NextApiRequest, NextApiResponse } from 'next';
import { PaymentRepo } from '@/server/dbModels';
import { resolveOrder } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const orderId = req.query.orderId as string;
    const order = await resolveOrder(orderId);
    if (!order) return res.json({ success: true, data: [] });

    const payments = await PaymentRepo.findByOrderId(order.id);
    return res.json({ success: true, data: payments });
  } catch (err) {
    console.error('GET /api/payments/order/[orderId] error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
