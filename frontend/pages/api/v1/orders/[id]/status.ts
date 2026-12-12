import type { NextApiRequest, NextApiResponse } from 'next';
import { NotificationRepo, OrderRepo, OrderStatusHistoryRepo } from '@/server/dbModels';
import {
  acceptOrder,
  dispatchOrder,
  formatOrder,
  receiveShipment,
  resolveOrder,
} from '@/server/supplyChain';
import type { DeliveryStatus, SupplyChainStage } from '@/types/database';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const status = req.body?.status as DeliveryStatus;
    const existing = await resolveOrder(req.query.id as string);
    if (!existing) return res.status(404).json({ success: false, message: 'Order not found' });

    let resultOrder: any = null;

    if (status === 'ACCEPTED') {
      resultOrder = await acceptOrder(existing.id);
    } else if (status === 'DISPATCHED') {
      resultOrder = await dispatchOrder(existing.id);
    } else if (status === 'DELIVERED') {
      const targetStage = (existing.buyer?.role || 'PROCESSOR') as SupplyChainStage;
      const received = await receiveShipment(existing.id, targetStage);
      if (received.error) {
        return res
          .status(received.statusCode || 400)
          .json({ success: false, message: received.error });
      }
      resultOrder = received.data;
    } else {
      const updated = await OrderRepo.updateById(existing.id, { delivery_status: status });
      await OrderStatusHistoryRepo.create({
        order_id: existing.id,
        previous_status: existing.delivery_status,
        new_status: status,
      });
      resultOrder = formatOrder({ ...existing, ...updated });
    }

    const targetUserId = status === 'DELIVERED' ? existing.seller_id : existing.buyer_id;
    const notifMsg =
      status === 'ACCEPTED'
        ? `Your order ${existing.order_number} was accepted.`
        : status === 'DISPATCHED'
          ? `Your order ${existing.order_number} has been dispatched.`
          : `Your order ${existing.order_number} has been marked as delivered and payment released.`;

    await NotificationRepo.create({
      user_id: targetUserId,
      title: 'Order Status Update',
      message: notifMsg,
      type: 'ORDER_UPDATE',
    });

    return res.json({ success: true, data: resultOrder });
  } catch (err) {
    console.error('PUT /api/v1/orders/[id]/status error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
