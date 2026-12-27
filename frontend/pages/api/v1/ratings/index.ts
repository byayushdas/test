import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { RatingRepo } from '@/server/dbModels';
import { resolveOrder, resolveUser } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const { revieweeId, reviewerId, orderId } = req.query;

      if (orderId) {
        const order = await resolveOrder(String(orderId));
        if (!order) return res.json({ success: true, data: [] });
        const ratings = await RatingRepo.findByOrderId(order.id);
        return res.json({ success: true, data: ratings });
      }

      if (!revieweeId) {
        return res.status(400).json({ success: false, message: 'revieweeId or orderId required' });
      }

      const reviewee = await resolveUser(String(revieweeId));
      if (!reviewee) return res.json({ success: true, data: [], eligibleOrders: [] });

      const { data: enrichedRatings, error: ratingsErr } = await supabaseAdmin
        .from('ratings')
        .select(
          `
          *,
          reviewer:profiles!ratings_reviewer_id_fkey(id, name, role, unique_id, profile_photo_url),
          order:orders!ratings_order_id_fkey(id, order_number)
          `
        )
        .eq('reviewee_id', reviewee.id)
        .order('created_at', { ascending: false });

      if (ratingsErr) throw ratingsErr;

      let eligibleOrders: Array<{ id: string; orderNumber: string; deliveredAt: string | null }> = [];
      if (reviewerId) {
        const reviewer = await resolveUser(String(reviewerId));
        if (reviewer && reviewer.id !== reviewee.id) {
          const { data: orders } = await supabaseAdmin
            .from('orders')
            .select('id, order_number, delivered_at')
            .eq('delivery_status', 'DELIVERED')
            .or(
              `and(buyer_id.eq.${reviewer.id},seller_id.eq.${reviewee.id}),and(seller_id.eq.${reviewer.id},buyer_id.eq.${reviewee.id})`
            )
            .order('delivered_at', { ascending: false });

          const alreadyRatedOrderIds = new Set(
            (enrichedRatings || [])
              .filter((r: any) => r.reviewer_id === reviewer.id)
              .map((r: any) => r.order_id)
          );

          eligibleOrders = (orders || [])
            .filter((o: any) => !alreadyRatedOrderIds.has(o.id))
            .map((o: any) => ({
              id: o.id,
              orderNumber: o.order_number,
              deliveredAt: o.delivered_at,
            }));
        }
      }

      return res.json({
        success: true,
        data: enrichedRatings || [],
        eligibleOrders,
        averageRating: Number(reviewee.average_rating || 0),
        reviewCount: reviewee.review_count || 0,
      });
    } catch (err) {
      console.error('GET /api/v1/ratings error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { reviewerId, revieweeId, orderId, value, comment } = req.body || {};
      if (!reviewerId || !revieweeId || !orderId || value === undefined || value === null) {
        return res.status(400).json({
          success: false,
          message: 'reviewerId, revieweeId, orderId, and value (1-5) are required',
        });
      }

      const numValue = Number(value);
      if (!Number.isInteger(numValue) || numValue < 1 || numValue > 5) {
        return res.status(400).json({
          success: false,
          message: 'Rating value must be a whole number between 1 and 5.',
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

      if (reviewer.id === reviewee.id) {
        return res.status(400).json({
          success: false,
          message: 'You cannot submit a rating for your own profile.',
        });
      }

      if (order.delivery_status !== 'DELIVERED') {
        return res.status(400).json({
          success: false,
          message: 'Ratings can only be submitted after the order is delivered.',
        });
      }

      const isParticipantPair =
        (order.buyer_id === reviewer.id && order.seller_id === reviewee.id) ||
        (order.seller_id === reviewer.id && order.buyer_id === reviewee.id);

      if (!isParticipantPair) {
        return res.status(403).json({
          success: false,
          message: 'Only the buyer or seller on this delivered order can submit a rating.',
        });
      }

      const existingOrderRatings = await RatingRepo.findByOrderId(order.id);
      if (existingOrderRatings.some((r) => r.reviewer_id === reviewer.id)) {
        return res.status(409).json({
          success: false,
          message: 'You have already submitted a rating for this order.',
        });
      }

      const rating = await RatingRepo.create({
        reviewer_id: reviewer.id,
        reviewee_id: reviewee.id,
        order_id: order.id,
        value: numValue,
        comment: comment ? String(comment).trim() || null : null,
      });

      const refreshedProfile = await resolveUser(reviewee.id);

      return res.status(201).json({
        success: true,
        data: rating,
        averageRating: Number(refreshedProfile?.average_rating || 0),
        reviewCount: refreshedProfile?.review_count || 0,
      });
    } catch (err: any) {
      console.error('POST /api/v1/ratings error:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
