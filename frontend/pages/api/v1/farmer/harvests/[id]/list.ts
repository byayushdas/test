import type { NextApiRequest, NextApiResponse } from 'next';
import { BatchEventRepo, BatchRepo } from '@/server/dbModels';
import { enrichBatchesWithLineage, resolveBatch } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const batch = await resolveBatch(req.query.id as string);
    if (!batch) return res.status(404).json({ success: false, message: 'Harvest not found' });

    if (batch.status !== 'LISTED' && Number(batch.remaining_quantity) <= 0) {
      return res
        .status(400)
        .json({ success: false, message: 'Cannot list a batch with 0kg available' });
    }

    const nextStatus = batch.status === 'LISTED' ? 'UNLISTED' : 'LISTED';
    const updated = await BatchRepo.updateById(batch.id, { status: nextStatus });

    await BatchEventRepo.create({
      batch_id: batch.id,
      sender_id: batch.current_owner_id,
      event_type: nextStatus,
      event_details: { status: nextStatus },
    });

    const [enriched] = await enrichBatchesWithLineage([{ ...batch, ...updated }]);
    return res.json({ success: true, data: enriched });
  } catch (err) {
    console.error('PUT /api/v1/farmer/harvests/[id]/list error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
