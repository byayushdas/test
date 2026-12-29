import type { NextApiRequest, NextApiResponse } from 'next';
import { BatchLineageRepo } from '@/server/dbModels';
import { resolveBatch } from '@/server/supplyChain';
import { getBackwardTrace, getForwardTrace } from '@/server/traceability';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const batch = await resolveBatch(req.query.id as string);
    if (!batch) return res.status(404).json({ success: false, message: 'Batch not found' });

    const [parents, children, backward, forward] = await Promise.all([
      BatchLineageRepo.findParentsByChild(batch.id),
      BatchLineageRepo.findChildrenByParent(batch.id),
      getBackwardTrace(batch.id),
      getForwardTrace(batch.id),
    ]);

    return res.json({
      success: true,
      data: {
        parents,
        children,
        backward,
        forward,
      },
    });
  } catch (err) {
    console.error('GET /api/v1/batches/[id]/lineage error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
