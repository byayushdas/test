import type { NextApiRequest, NextApiResponse } from 'next';
import { resolveShipment } from '@/server/traceability';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const shipment = await resolveShipment(req.query.id as string);
    if (!shipment) {
      return res.status(404).json({ success: false, message: 'Shipment not found' });
    }
    return res.json({ success: true, data: shipment });
  } catch (err) {
    console.error('GET /api/v1/shipments/[id] error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
