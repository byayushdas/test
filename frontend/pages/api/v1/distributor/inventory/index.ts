import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { BatchEventRepo, BatchLineageRepo, BatchRepo } from '@/server/dbModels';
import {
  enrichBatchesWithLineage,
  findOrCreateProduct,
  resolveBatch,
  resolveUser,
} from '@/server/supplyChain';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const userId = req.query.userId as string | undefined;
      if (!userId) return res.status(400).json({ success: false, message: 'userId required' });

      const distributor = await resolveUser(userId);
      if (!distributor) return res.json({ success: true, data: [] });

      const { data: items, error } = await supabaseAdmin
        .from('batches')
        .select('*, product:products(*), owner:profiles!batches_current_owner_id_fkey(id, name, unique_id, role)')
        .eq('current_owner_id', distributor.id)
        .eq('stage', 'DISTRIBUTOR')
        .order('created_at', { ascending: false });

      if (error) throw error;
      const enriched = await enrichBatchesWithLineage(items || []);
      return res.json({ success: true, data: enriched });
    } catch (err) {
      console.error('GET /api/v1/distributor/inventory error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const {
        userId,
        productName,
        category,
        quantity,
        pricePerUnit,
        parentProcessedBatchId,
        parentProcessedBatchIds,
        isTransformingExisting,
        productImage,
        qrCodeUrl,
        traceUrl,
        date,
        batchId,
      } = req.body || {};

      if (!userId || !productName || !quantity || !pricePerUnit) {
        return res.status(400).json({ success: false, message: 'Missing required fields' });
      }

      const distributor = await resolveUser(userId);
      if (!distributor) {
        return res.status(404).json({ success: false, message: 'Distributor not found' });
      }

      let rawParentList: string[] = Array.isArray(parentProcessedBatchIds)
        ? parentProcessedBatchIds
        : parentProcessedBatchId
          ? [parentProcessedBatchId]
          : [];
      if (typeof rawParentList[0] === 'string' && rawParentList[0].includes(',')) {
        rawParentList = rawParentList[0]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }

      const resolvedParents: any[] = [];
      for (const pId of rawParentList) {
        if (!pId) continue;
        const pBatch = await resolveBatch(pId);
        if (pBatch) resolvedParents.push(pBatch);
      }

      let finalQrCodeUrl = qrCodeUrl || null;
      let finalTraceUrl = traceUrl || null;
      if (isTransformingExisting && resolvedParents.length === 1) {
        finalQrCodeUrl = resolvedParents[0].qr_code_path || finalQrCodeUrl;
        finalTraceUrl = resolvedParents[0].trace_url || finalTraceUrl;
      }

      const product = await findOrCreateProduct(productName, category || 'Processed Goods', 'kg');
      const qty = parseFloat(quantity);

      const created = await BatchRepo.create({
        ...(batchId ? { batch_code: batchId } : {}),
        product_id: product.id,
        current_owner_id: distributor.id,
        stage: 'DISTRIBUTOR',
        quantity: qty,
        original_quantity: qty,
        remaining_quantity: qty,
        price_per_unit: parseFloat(pricePerUnit),
        harvest_date: date ? new Date(date).toISOString().split('T')[0] : null,
        status: 'IN_STOCK',
        image_path: productImage || null,
        qr_code_path: finalQrCodeUrl,
        trace_url: finalTraceUrl,
      });

      let amountToDeduct = qty;
      for (const parentBatch of resolvedParents) {
        if (amountToDeduct <= 0) break;
        const avail = Number(parentBatch.remaining_quantity);
        const deduct = avail > 0 ? Math.min(avail, amountToDeduct) : amountToDeduct;

        if (avail > 0) {
          await BatchRepo.updateById(parentBatch.id, {
            remaining_quantity: Math.max(0, avail - deduct),
          });
        }
        await BatchLineageRepo.create({
          parent_batch_id: parentBatch.id,
          child_batch_id: created.id,
          quantity_used: deduct > 0 ? deduct : qty,
        });
        amountToDeduct -= deduct;
      }

      await BatchEventRepo.create({
        batch_id: created.id,
        sender_id: distributor.id,
        event_type: 'CREATED',
        event_details: {
          itemType: 'DISTRIBUTED',
          parentBatchIds: resolvedParents.map((p) => p.id),
        },
      });

      const [enriched] = await enrichBatchesWithLineage([{ ...created, product, owner: distributor }]);
      return res.status(201).json({ success: true, data: enriched });
    } catch (err) {
      console.error('POST /api/v1/distributor/inventory error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
