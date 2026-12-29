import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '../lib/supabaseServer';
import type { SupplyChainStage } from '../types/database';
import { getRoleAnalytics } from './analytics';
import { OrderItemRepo, OrderRepo, OrderStatusHistoryRepo } from './dbModels';
import {
  acceptOrder,
  dispatchOrder,
  formatOrder,
  queryOrdersForParticipant,
  receiveShipment,
  rejectOrderOrDelivery,
  resolveBatch,
  resolveUser,
} from './supplyChain';

export async function handleMarketplaceGet(
  req: NextApiRequest,
  res: NextApiResponse,
  sellerStage: 'FARMER' | 'PROCESSOR' | 'DISTRIBUTOR'
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const { search, category } = req.query;
    const ownerJoin =
      sellerStage === 'FARMER'
        ? 'owner:profiles!batches_current_owner_id_fkey(id, name, unique_id, farmer_profiles(*))'
        : sellerStage === 'PROCESSOR'
          ? 'owner:profiles!batches_current_owner_id_fkey(id, name, unique_id, processor_profiles(*))'
          : 'owner:profiles!batches_current_owner_id_fkey(id, name, unique_id, distributor_profiles(*))';

    const { data: batches, error } = await supabaseAdmin
      .from('batches')
      .select(`*, product:products(*), ${ownerJoin}`)
      .eq('stage', sellerStage)
      .eq('status', 'LISTED')
      .gt('remaining_quantity', 0)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const term = search ? String(search).toLowerCase() : '';
    const catFilter = category ? String(category) : '';

    const filtered = (batches || []).filter((b: any) => {
      if (catFilter && b.product?.category !== catFilter) return false;
      if (term) {
        const matchName = b.product?.product_name?.toLowerCase().includes(term);
        const matchCat = b.product?.category?.toLowerCase().includes(term);
        const matchCode =
          b.batch_code?.toLowerCase().includes(term) || b.id.toLowerCase().includes(term);
        return matchName || matchCat || matchCode;
      }
      return true;
    });

    const mapped = filtered.map((b: any) => {
      const owner = b.owner;
      const qty = Number(b.remaining_quantity);
      const price = Number(b.price_per_unit);
      const dateStr = b.created_at
        ? new Date(b.created_at).toLocaleDateString('en-US', {
            month: 'short',
            day: '2-digit',
            year: 'numeric',
          })
        : 'Recently Added';

      if (sellerStage === 'FARMER') {
        const fp = Array.isArray(owner?.farmer_profiles)
          ? owner.farmer_profiles[0]
          : owner?.farmer_profiles;
        return {
          id: b.id,
          batchId: b.batch_code,
          cropName: b.product?.product_name || 'Crop',
          category: b.product?.category || 'General',
          farmerName: owner?.name || 'Registered Farmer',
          farmerLocation: fp?.farm_location || 'Location not provided',
          quantity: qty,
          unit: b.product?.unit || 'kg',
          pricePerUnit: price,
          totalPrice: qty * price,
          harvestDate: b.harvest_date
            ? new Date(b.harvest_date).toLocaleDateString('en-US', {
                month: 'short',
                day: '2-digit',
                year: 'numeric',
              })
            : 'Recently Harvested',
          hasQrCode: !!b.qr_code_path,
          imageUrl: b.image_path || '',
          traceUrl: b.trace_url,
          cropVariety: b.crop_variety || undefined,
          cultivationDate: b.cultivation_date || undefined,
          qualityGrade: b.quality_grade || undefined,
          certificationDetails: b.certification_details || {},
          batchType: b.batch_type || 'ORIGINAL',
        };
      }

      if (sellerStage === 'PROCESSOR') {
        const pp = Array.isArray(owner?.processor_profiles)
          ? owner.processor_profiles[0]
          : owner?.processor_profiles;
        return {
          id: b.id,
          batchId: b.batch_code,
          productName: b.product?.product_name || 'Product',
          cropName: b.product?.product_name || 'Product',
          category: b.product?.category || 'General',
          processorName: owner?.name || 'Registered Processor',
          processorLocation: pp?.facility_location || 'Location not provided',
          farmerName: owner?.name || 'Registered Processor',
          farmerLocation: pp?.facility_location || 'Location not provided',
          quantity: qty,
          unit: b.product?.unit || 'kg',
          pricePerUnit: price,
          totalPrice: qty * price,
          processingDate: dateStr,
          harvestDate: b.harvest_date
            ? new Date(b.harvest_date).toLocaleDateString('en-US', {
                month: 'short',
                day: '2-digit',
                year: 'numeric',
              })
            : dateStr,
          hasQrCode: !!b.qr_code_path,
          imageUrl: b.image_path || '',
          traceUrl: b.trace_url,
          cropVariety: b.crop_variety || undefined,
          cultivationDate: b.cultivation_date || undefined,
          qualityGrade: b.quality_grade || undefined,
          certificationDetails: b.certification_details || {},
          batchType: b.batch_type || 'ORIGINAL',
        };
      }

      const dp = Array.isArray(owner?.distributor_profiles)
        ? owner.distributor_profiles[0]
        : owner?.distributor_profiles;
      return {
        id: b.id,
        batchId: b.batch_code,
        productName: b.product?.product_name || 'Product',
        cropName: b.product?.product_name || 'Product',
        category: b.product?.category || 'General',
        distributorName: owner?.name || 'Registered Distributor',
        distributorLocation: dp?.location || 'Location not provided',
        farmerName: owner?.name || 'Registered Distributor',
        farmerLocation: dp?.location || 'Location not provided',
        quantity: qty,
        unit: b.product?.unit || 'kg',
        pricePerUnit: price,
        totalPrice: qty * price,
        date: dateStr,
        harvestDate: b.harvest_date
          ? new Date(b.harvest_date).toLocaleDateString('en-US', {
              month: 'short',
              day: '2-digit',
              year: 'numeric',
            })
          : dateStr,
        hasQrCode: !!b.qr_code_path,
        imageUrl: b.image_path || '',
        traceUrl: b.trace_url,
      };
    });

    return res.json({ success: true, data: mapped });
  } catch (err) {
    console.error(`GET marketplace (${sellerStage}) error:`, err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

export async function handleMarketplaceOrderPost(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const { buyerId, batchId, quantityKg } = req.body;
    if (!buyerId || !batchId || !quantityKg) {
      return res
        .status(400)
        .json({ success: false, message: 'buyerId, batchId, quantityKg required' });
    }

    const batch = await resolveBatch(batchId);
    if (!batch) return res.status(404).json({ success: false, message: 'Batch not found' });
    if (batch.status !== 'LISTED') {
      return res
        .status(400)
        .json({ success: false, message: 'Batch is not available for purchase' });
    }

    const buyer = await resolveUser(buyerId);
    if (!buyer) return res.status(404).json({ success: false, message: 'Buyer not found' });

    const qty = parseFloat(quantityKg);
    const available = Number(batch.remaining_quantity);
    if (Math.abs(qty - available) > 0.0001) {
      return res.status(400).json({
        success: false,
        message: `Partial batch purchase is not allowed. You must purchase the entire batch (${available} ${batch.product?.unit || 'kg'}).`,
      });
    }

    const created = await OrderRepo.create({
      buyer_id: buyer.id,
      seller_id: batch.current_owner_id,
      delivery_status: 'PENDING_SELLER_ACCEPTANCE',
      escrow_status: 'PENDING',
    });

    await OrderItemRepo.create({
      order_id: created.id,
      batch_id: batch.id,
      quantity: qty,
      price_per_unit: Number(batch.price_per_unit),
    });

    await OrderStatusHistoryRepo.create({
      order_id: created.id,
      previous_status: null,
      new_status: 'PENDING_SELLER_ACCEPTANCE',
      changed_by: buyer.id,
    });

    const refreshed = await OrderRepo.findById(created.id);
    return res.status(201).json({ success: true, data: formatOrder(refreshed) });
  } catch (err) {
    console.error('POST marketplace/order error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

export async function handleOrdersList(
  req: NextApiRequest,
  res: NextApiResponse,
  field: 'seller_id' | 'buyer_id',
  role: SupplyChainStage,
  excludeDispatchedRejected = false
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const userId = req.query.userId as string | undefined;
    if (!userId) return res.status(400).json({ success: false, message: 'userId required' });

    const orders = await queryOrdersForParticipant(
      userId,
      field,
      role,
      excludeDispatchedRejected
        ? (o) => !(o.deliveryStatus === 'REJECTED' && !!o.dispatchedAt)
        : undefined
    );
    return res.json({ success: true, data: orders });
  } catch (err) {
    console.error(`GET purchase-orders (${role}) error:`, err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

export async function handleShipmentsList(
  req: NextApiRequest,
  res: NextApiResponse,
  field: 'seller_id' | 'buyer_id',
  role: SupplyChainStage,
  requireDispatchedOnReject = true
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const userId = req.query.userId as string | undefined;
    if (!userId) return res.status(400).json({ success: false, message: 'userId required' });

    const shipments = await queryOrdersForParticipant(userId, field, role, (o) =>
      ['DISPATCHED', 'DELIVERED'].includes(o.deliveryStatus) ||
      (o.deliveryStatus === 'REJECTED' && (!requireDispatchedOnReject || !!o.dispatchedAt))
    );
    return res.json({ success: true, data: shipments });
  } catch (err) {
    console.error(`GET shipments (${role}) error:`, err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

export async function handleOrderAction(
  req: NextApiRequest,
  res: NextApiResponse,
  action: 'accept' | 'reject' | 'dispatch' | 'receive' | 'reject-delivery',
  roleStage?: SupplyChainStage,
  requireDispatched = false
) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const targetId = (req.query.id || req.query.orderId) as string;
    if (!targetId) {
      return res.status(400).json({ success: false, message: 'Order ID is required' });
    }

    if (action === 'accept') {
      const order = await acceptOrder(targetId, req.body?.userId);
      if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
      return res.json({ success: true, data: order });
    }

    if (action === 'dispatch') {
      const order = await dispatchOrder(targetId, req.body?.userId);
      if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
      return res.json({ success: true, data: order });
    }

    if (action === 'reject' || action === 'reject-delivery') {
      const order = await rejectOrderOrDelivery(targetId, {
        reason: req.body?.reason,
        isDeliveryRejection: action === 'reject-delivery',
        actorUserId: req.body?.userId,
      });
      if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
      return res.json({ success: true, data: order });
    }

    const result = await receiveShipment(targetId, roleStage || 'PROCESSOR', {
      requireDispatched,
      actorUserId: req.body?.userId,
    });
    if (result.error) {
      return res
        .status(result.statusCode || 400)
        .json({ success: false, message: result.error });
    }
    return res.json({ success: true, data: result.data });
  } catch (err) {
    console.error(`Order action (${action}) error:`, err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

export async function handleRoleReports(
  req: NextApiRequest,
  res: NextApiResponse,
  role: SupplyChainStage
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const userId = req.query.userId as string | undefined;
    const timeframe = (req.query.timeframe as string | undefined) || 'MONTHLY';
    if (!userId) return res.status(400).json({ success: false, message: 'userId required' });

    const data = await getRoleAnalytics(userId, role, timeframe);
    return res.json({ success: true, data });
  } catch (err) {
    console.error(`GET reports (${role}) error:`, err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
