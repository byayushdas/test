import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { BatchRepo } from '@/server/dbModels';
import {
  enrichBatchesWithLineage,
  resolveBatch,
  toSqlBatchStatus,
} from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const id = req.query.id as string;

  if (req.method === 'GET') {
    try {
      const batch = await resolveBatch(id);
      if (!batch) return res.status(404).json({ success: false, message: 'Batch not found' });
      const [enriched] = await enrichBatchesWithLineage([batch]);
      return res.json({ success: true, data: enriched });
    } catch (err) {
      console.error('GET /api/v1/batches/[id] error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  if (req.method === 'PUT') {
    try {
      const batch = await resolveBatch(id);
      if (!batch) return res.status(404).json({ success: false, message: 'Batch not found' });

      const body = req.body || {};
      const updates: Record<string, any> = {};
      if (body.quantity !== undefined) updates.quantity = parseFloat(body.quantity);
      if (body.remaining_quantity !== undefined) {
        updates.remaining_quantity = parseFloat(body.remaining_quantity);
      }
      if (body.pricePerUnit !== undefined || body.price_per_unit !== undefined) {
        updates.price_per_unit = parseFloat(body.pricePerUnit ?? body.price_per_unit);
      }
      if (body.status !== undefined) updates.status = toSqlBatchStatus(body.status);
      if (body.image_path !== undefined || body.imagePath !== undefined) {
        updates.image_path = body.image_path ?? body.imagePath;
      }
      if (body.qr_code_path !== undefined || body.qrCodePath !== undefined) {
        updates.qr_code_path = body.qr_code_path ?? body.qrCodePath;
      }
      if (body.trace_url !== undefined || body.traceUrl !== undefined) {
        updates.trace_url = body.trace_url ?? body.traceUrl;
      }

      const updated = await BatchRepo.updateById(batch.id, updates);
      const [enriched] = await enrichBatchesWithLineage([{ ...batch, ...updated }]);
      return res.json({ success: true, data: enriched });
    } catch (err) {
      console.error('PUT /api/v1/batches/[id] error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const batch = await resolveBatch(id);
      if (!batch) return res.json({ success: true, message: 'Batch deleted' });
      await supabaseAdmin.from('batch_events').delete().eq('batch_id', batch.id);
      await BatchRepo.deleteById(batch.id);
      return res.json({ success: true, message: 'Batch deleted' });
    } catch (err) {
      console.error('DELETE /api/v1/batches/[id] error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
