import type { NextApiRequest, NextApiResponse } from 'next';
import { BatchEventRepo } from '@/server/dbModels';
import { resolveBatch } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const batch = await resolveBatch(req.query.id as string);
    if (!batch) return res.status(404).json({ success: false, message: 'Batch not found' });
    const events = await BatchEventRepo.findByBatchId(batch.id);
    return res.json({ success: true, data: events });
  } catch (err) {
    console.error('GET /api/v1/batches/[id]/events error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
