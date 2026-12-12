import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { BatchLineageRepo, BatchRepo } from '@/server/dbModels';
import { resolveBatch } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'DELETE') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const batchToDelete = await resolveBatch(req.query.id as string);
    if (!batchToDelete) return res.status(404).json({ success: false, message: 'Item not found' });

    const parentLinks = await BatchLineageRepo.findParentsByChild(batchToDelete.id);
    for (const link of parentLinks) {
      const parent = await BatchRepo.findById(link.parent_batch_id);
      if (parent) {
        const restored = Math.min(
          Number(parent.quantity),
          Number(parent.remaining_quantity) + Number(link.quantity_used)
        );
        await BatchRepo.updateById(parent.id, { remaining_quantity: restored });
      }
    }

    await supabaseAdmin.from('batch_lineage').delete().eq('child_batch_id', batchToDelete.id);
    await supabaseAdmin.from('processing_records').delete().eq('output_batch_id', batchToDelete.id);
    await supabaseAdmin.from('batch_events').delete().eq('batch_id', batchToDelete.id);
    await BatchRepo.deleteById(batchToDelete.id);

    return res.json({ success: true, message: 'Item deleted and raw materials restored' });
  } catch (err) {
    console.error('DELETE /api/v1/processor/inventory/[id] error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
