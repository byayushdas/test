import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { resolveUser } from '@/server/supplyChain';
import { TraceabilityError, createDistributorShipment } from '@/server/traceability';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const { userId, role } = req.query;
      if (!userId) {
        return res.status(400).json({ success: false, message: 'userId is required' });
      }

      const user = await resolveUser(String(userId));
      if (!user) return res.json({ success: true, data: [] });

      const filterField =
        String(role || user.role).toUpperCase() === 'RETAILER'
          ? 'retailer_id'
          : 'distributor_id';

      const { data, error } = await supabaseAdmin
        .from('shipments')
        .select(
          `
          *,
          distributor:profiles!shipments_distributor_id_fkey(id, name, unique_id, role),
          retailer:profiles!shipments_retailer_id_fkey(id, name, unique_id, role),
          items:shipment_items(
            *,
            batch:batches(
              *,
              product:products(*),
              origin_farmer:profiles!batches_origin_farmer_id_fkey(id, name, unique_id, role)
            )
          )
          `
        )
        .eq(filterField, user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return res.json({ success: true, data: data || [] });
    } catch (err) {
      console.error('GET /api/v1/distributor/shipments/group error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { distributorId, retailerId, batchIds, destinationAddress } = req.body || {};
      if (!distributorId || !retailerId || !Array.isArray(batchIds) || batchIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'distributorId, retailerId, and batchIds are required.',
        });
      }

      const shipment = await createDistributorShipment({
        distributorId: String(distributorId),
        retailerId: String(retailerId),
        batchIds: batchIds.map(String),
        destinationAddress: destinationAddress ? String(destinationAddress) : undefined,
      });

      return res.status(201).json({ success: true, data: shipment });
    } catch (err: any) {
      if (err instanceof TraceabilityError) {
        return res.status(err.statusCode).json({ success: false, message: err.message });
      }
      console.error('POST /api/v1/distributor/shipments/group error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
