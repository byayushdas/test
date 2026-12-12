import type { NextApiRequest, NextApiResponse } from 'next';
import { RatingRepo } from '@/server/dbModels';
import { resolveOrder, resolveUser } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const { revieweeId, orderId } = req.query;
      if (orderId) {
        const order = await resolveOrder(String(orderId));
        if (!order) return res.json({ success: true, data: [] });
        const ratings = await RatingRepo.findByOrderId(order.id);
        return res.json({ success: true, data: ratings });
      }
      if (!revieweeId) {
        return res.status(400).json({ success: false, message: 'revieweeId or orderId required' });
      }
      const user = await resolveUser(String(revieweeId));
      if (!user) return res.json({ success: true, data: [] });
      const ratings = await RatingRepo.findByRevieweeId(user.id);
      return res.json({ success: true, data: ratings });
    } catch (err) {
      console.error('GET /api/v1/ratings error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { reviewerId, revieweeId, orderId, value, comment } = req.body || {};
      if (!reviewerId || !revieweeId || !orderId || !value) {
        return res.status(400).json({
          success: false,
          message: 'reviewerId, revieweeId, orderId, and value (1-5) are required',
        });
      }

      const [reviewer, reviewee, order] = await Promise.all([
        resolveUser(String(reviewerId)),
        resolveUser(String(revieweeId)),
        resolveOrder(String(orderId)),
      ]);

      if (!reviewer || !reviewee || !order) {
        return res.status(404).json({ success: false, message: 'User or order not found' });
      }

      const rating = await RatingRepo.create({
        reviewer_id: reviewer.id,
        reviewee_id: reviewee.id,
        order_id: order.id,
        value: parseInt(value, 10),
        comment: comment || null,
      });

      return res.status(201).json({ success: true, data: rating });
    } catch (err: any) {
      console.error('POST /api/v1/ratings error:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
