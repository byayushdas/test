import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { BatchRepo } from '@/server/dbModels';
import { resolveBatch } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'DELETE') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const batch = await resolveBatch(req.query.id as string);
    if (!batch) return res.json({ success: true, message: 'Item deleted' });

    await supabaseAdmin.from('batch_lineage').delete().eq('child_batch_id', batch.id);
    await supabaseAdmin.from('batch_events').delete().eq('batch_id', batch.id);
    await BatchRepo.deleteById(batch.id);
    return res.json({ success: true, message: 'Item deleted' });
  } catch (err) {
    console.error('DELETE /api/v1/distributor/inventory/[id] error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
