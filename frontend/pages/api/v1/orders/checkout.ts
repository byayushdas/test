import type { NextApiRequest, NextApiResponse } from 'next';
import {
  BatchRepo,
  FinancialTransactionRepo,
  NotificationRepo,
  OrderItemRepo,
  OrderRepo,
  OrderStatusHistoryRepo,
  PaymentRepo,
} from '@/server/dbModels';
import { resolveBatch, resolveUser } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const { buyerId, buyerRole, items, paymentId, deliveryAddress } = req.body || {};

    if (!buyerId || !buyerRole || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Missing checkout data' });
    }

    const buyer = await resolveUser(buyerId);
    if (!buyer) {
      return res.status(404).json({ success: false, message: 'Buyer not found' });
    }

    const orderNumbers: string[] = [];

    for (const item of items) {
      const targetBatchId =
        item.batchId ||
        item.id ||
        (item.harvestItem && (item.harvestItem.id || item.harvestItem.batchId));
      const qty = parseFloat(item.quantity || item.selectedQuantity);

      if (!targetBatchId || !Number.isFinite(qty) || qty <= 0) {
        continue;
      }

      const batch = await resolveBatch(targetBatchId);
      if (!batch) {
        continue;
      }

      const available = Number(batch.remaining_quantity);
      if (available <= 0 || batch.status !== 'LISTED') {
        return res.status(400).json({
          success: false,
          message: `Batch ${batch.batch_code} is not available for purchase.`,
        });
      }

      if (Math.abs(qty - available) > 0.0001) {
        return res.status(400).json({
          success: false,
          message: `Partial batch purchase is not allowed. You must purchase the full batch (${available} ${batch.product?.unit || 'kg'}).`,
        });
      }

      // Full-batch order: unlist the batch while preserving its physical quantity until delivery
      await BatchRepo.updateById(batch.id, {
        status: 'UNLISTED',
      });

      const sellerId = batch.current_owner_id;
      if (sellerId === buyer.id) {
        return res
          .status(400)
          .json({ success: false, message: 'Buyer and seller cannot be the same user' });
      }

      const createdOrder = await OrderRepo.create({
        buyer_id: buyer.id,
        seller_id: sellerId,
        delivery_address: deliveryAddress || null,
        delivery_status: 'PENDING_SELLER_ACCEPTANCE',
        escrow_status: 'LOCKED',
        payment_mode: paymentId ? 'RAZORPAY' : 'ESCROW',
      });

      await OrderItemRepo.create({
        order_id: createdOrder.id,
        batch_id: batch.id,
        quantity: qty,
        price_per_unit: Number(batch.price_per_unit),
      });

      await OrderStatusHistoryRepo.create({
        order_id: createdOrder.id,
        previous_status: null,
        new_status: 'PENDING_SELLER_ACCEPTANCE',
        changed_by: buyer.id,
        remarks: 'Order placed via marketplace checkout',
      });

      const refreshedOrder = await OrderRepo.findById(createdOrder.id);
      const computedAmount = Number(
        refreshedOrder?.total_amount || qty * Number(batch.price_per_unit)
      );
      if (refreshedOrder?.order_number) {
        orderNumbers.push(refreshedOrder.order_number);
      }

      let paymentRecord: any = null;
      if (paymentId && refreshedOrder) {
        const uniqueGatewayId =
          items.length > 1 ? `${paymentId}_${refreshedOrder.order_number}` : paymentId;
        paymentRecord = await PaymentRepo.create({
          order_id: refreshedOrder.id,
          payer_id: buyer.id,
          amount: computedAmount,
          payment_gateway: 'RAZORPAY',
          gateway_payment_id: uniqueGatewayId,
          payment_status: 'CAPTURED',
        });
      }

      if (computedAmount > 0 && refreshedOrder) {
        await FinancialTransactionRepo.create({
          user_id: sellerId,
          order_id: refreshedOrder.id,
          payment_id: paymentRecord?.id || null,
          transaction_id: `escrow_${refreshedOrder.order_number}`,
          amount: computedAmount,
          transaction_type: 'ESCROW_HOLD',
          status: 'PENDING',
          description: `Escrow Hold for Order ${refreshedOrder.order_number}`,
        });

        await FinancialTransactionRepo.create({
          user_id: buyer.id,
          order_id: refreshedOrder.id,
          payment_id: paymentRecord?.id || null,
          transaction_id: paymentId
            ? `${paymentId}_${refreshedOrder.order_number}`
            : `pay_${Date.now()}_${refreshedOrder.order_number}`,
          amount: computedAmount,
          transaction_type: 'DEBIT_HOLD',
          status: 'PENDING',
          description: `Marketplace Purchase Hold for Order ${refreshedOrder.order_number}`,
        });
      }

      if (refreshedOrder) {
        await NotificationRepo.create({
          user_id: sellerId,
          title: 'New Crop Order Request',
          message: `You have received a new order (${refreshedOrder.order_number}) for ${qty}kg of ${batch.product?.product_name || 'Produce'}.`,
          type: 'ORDER_REQUEST',
        });
      }
    }

    return res.json({ success: true, message: 'Checkout completed successfully', orderNumbers });
  } catch (err) {
    console.error('POST /api/v1/orders/checkout error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
