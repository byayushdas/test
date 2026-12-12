import { supabaseAdmin } from '../lib/supabaseServer';
import type { SupplyChainStage } from '../types/database';
import { resolveUser } from './supplyChain';

function getTimeframeStartDate(timeframe?: string): string {
  const startDate = new Date();
  if (timeframe === 'WEEKLY') {
    startDate.setDate(startDate.getDate() - 7);
  } else if (timeframe === 'MONTHLY') {
    startDate.setMonth(startDate.getMonth() - 1);
  } else if (timeframe === 'YEARLY') {
    startDate.setFullYear(startDate.getFullYear() - 1);
  } else {
    startDate.setFullYear(2000);
  }
  return startDate.toISOString();
}

export async function getRoleAnalytics(
  userIdOrUniqueId: string,
  role: SupplyChainStage,
  timeframe?: string
) {
  const user = await resolveUser(userIdOrUniqueId);
  if (!user) {
    return {
      produceSold: '0 kg',
      produceTransformed: '0 kg',
      totalRevenue: '₹ 0',
      escrowLocked: '₹ 0',
      disputeRate: '0.0%',
      successfulShipments: 0,
      totalOrders: 0,
      cropBreakdown: [],
      productBreakdown: [],
    };
  }

  const startIso = getTimeframeStartDate(timeframe);
  const participantField = role === 'RETAILER' ? 'buyer_id' : 'seller_id';

  const { data: orders, error } = await supabaseAdmin
    .from('orders')
    .select('*, items:order_items(*, batch:batches(*, product:products(*)))')
    .eq(participantField, user.id)
    .gte('updated_at', startIso);

  if (error) throw error;

  let produceMoved = 0;
  let totalRevenue = 0;
  let escrowLocked = 0;
  let disputes = 0;
  let successfulShipments = 0;
  const itemMap: Record<string, { quantity: number; revenue: number }> = {};

  (orders || []).forEach((order: any) => {
    const orderAmt = Number(order.total_amount || 0);
    const orderQty = (order.items || []).reduce(
      (sum: number, it: any) => sum + Number(it.quantity || 0),
      0
    );

    if (order.delivery_status === 'DELIVERED' || order.escrow_status === 'RELEASED') {
      totalRevenue += orderAmt;
      produceMoved += orderQty;
      successfulShipments += 1;
    } else if (
      order.escrow_status === 'LOCKED' ||
      order.delivery_status === 'DISPATCHED' ||
      order.delivery_status === 'ACCEPTED'
    ) {
      escrowLocked += orderAmt;
      produceMoved += orderQty;
    }

    if (order.delivery_status === 'REJECTED') {
      disputes += 1;
    }

    if (
      order.delivery_status === 'DELIVERED' ||
      order.escrow_status === 'RELEASED' ||
      order.escrow_status === 'LOCKED' ||
      order.delivery_status === 'DISPATCHED' ||
      order.delivery_status === 'ACCEPTED'
    ) {
      (order.items || []).forEach((it: any) => {
        const name = it.batch?.product?.product_name || 'Crop Batch';
        if (!itemMap[name]) itemMap[name] = { quantity: 0, revenue: 0 };
        itemMap[name].quantity += Number(it.quantity || 0);
        itemMap[name].revenue += Number(it.subtotal || 0);
      });
    }
  });

  const totalCount = (orders || []).length;
  const disputeRate = totalCount > 0 ? ((disputes / totalCount) * 100).toFixed(1) : '0.0';

  let totalMappedRevenue = 0;
  Object.values(itemMap).forEach((v) => {
    totalMappedRevenue += v.revenue;
  });

  const breakdown = Object.keys(itemMap)
    .map((name) => {
      const data = itemMap[name];
      const percentage =
        totalMappedRevenue > 0 ? ((data.revenue / totalMappedRevenue) * 100).toFixed(1) : '0.0';
      return {
        name,
        quantity: `${data.quantity} kg`,
        revenue: `₹ ${data.revenue.toLocaleString('en-IN')}`,
        percentage,
      };
    })
    .sort((a, b) => parseFloat(b.percentage) - parseFloat(a.percentage));

  return {
    produceSold: `${produceMoved} kg`,
    produceTransformed: `${produceMoved} kg`,
    totalRevenue: `₹ ${totalRevenue.toLocaleString('en-IN')}`,
    escrowLocked: `₹ ${escrowLocked.toLocaleString('en-IN')}`,
    disputeRate: `${disputeRate}%`,
    successfulShipments,
    totalOrders: totalCount,
    cropBreakdown: breakdown,
    productBreakdown: breakdown,
  };
}
