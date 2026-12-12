import type { NextApiRequest, NextApiResponse } from 'next';
import { BatchEventRepo, BatchRepo } from '@/server/dbModels';
import { enrichBatchesWithLineage, resolveBatch } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const item = await resolveBatch(req.query.id as string);
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });

    if (item.status !== 'LISTED' && Number(item.remaining_quantity) <= 0) {
      return res
        .status(400)
        .json({ success: false, message: 'Cannot list an item with 0kg available' });
    }

    const nextStatus = item.status === 'LISTED' ? 'IN_STOCK' : 'LISTED';
    const updated = await BatchRepo.updateById(item.id, { status: nextStatus });

    await BatchEventRepo.create({
      batch_id: item.id,
      sender_id: item.current_owner_id,
      event_type: nextStatus === 'LISTED' ? 'LISTED' : 'UNLISTED',
      event_details: { status: nextStatus },
    });

    const [enriched] = await enrichBatchesWithLineage([{ ...item, ...updated }]);
    return res.json({ success: true, data: enriched });
  } catch (err) {
    console.error('PUT /api/v1/distributor/inventory/[id]/list error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
