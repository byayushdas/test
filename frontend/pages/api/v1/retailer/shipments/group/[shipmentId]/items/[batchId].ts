import type { NextApiRequest, NextApiResponse } from 'next';
import { TraceabilityError, confirmShipmentItemReceipt } from '@/server/traceability';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const shipmentId = req.query.shipmentId as string;
    const batchId = req.query.batchId as string;
    const { retailerId, action, rejectionReason } = req.body || {};

    if (!shipmentId || !batchId || !retailerId || !action) {
      return res.status(400).json({
        success: false,
        message: 'shipmentId, batchId, retailerId, and action (ACCEPT | REJECT) are required.',
      });
    }

    const normalizedAction = String(action).toUpperCase();
    if (normalizedAction !== 'ACCEPT' && normalizedAction !== 'REJECT') {
      return res.status(400).json({
        success: false,
        message: 'action must be ACCEPT or REJECT.',
      });
    }

    const updatedShipment = await confirmShipmentItemReceipt({
      shipmentIdOrCode: shipmentId,
      batchIdOrCode: batchId,
      retailerId: String(retailerId),
      action: normalizedAction,
      rejectionReason: rejectionReason ? String(rejectionReason) : undefined,
    });

    return res.json({ success: true, data: updatedShipment });
  } catch (err: any) {
    if (err instanceof TraceabilityError) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    console.error('PUT /api/v1/retailer/shipments/group/[shipmentId]/items/[batchId] error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
