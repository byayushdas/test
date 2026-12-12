import type { NextApiRequest, NextApiResponse } from 'next';
import { formatOrder, resolveOrder } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const order = await resolveOrder(req.query.id as string);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    return res.json({ success: true, data: formatOrder(order) });
  } catch (err) {
    console.error('GET /api/v1/orders/[id] error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
