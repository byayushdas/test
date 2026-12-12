import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import {
  BatchEventRepo,
  BatchLineageRepo,
  BatchRepo,
  ProcessingRecordRepo,
} from '@/server/dbModels';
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

      const processor = await resolveUser(userId);
      if (!processor) return res.json({ success: true, data: [] });

      const { data: items, error } = await supabaseAdmin
        .from('batches')
        .select('*, product:products(*), owner:profiles!batches_current_owner_id_fkey(id, name, unique_id, role)')
        .eq('current_owner_id', processor.id)
        .eq('stage', 'PROCESSOR')
        .order('created_at', { ascending: false });

      if (error) throw error;
      const enriched = await enrichBatchesWithLineage(items || []);
      return res.json({ success: true, data: enriched });
    } catch (err) {
      console.error('GET /api/v1/processor/inventory error:', err);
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
        parentRawBatchIds,
        isTransformingExisting,
        productImage,
        qrCodeUrl,
        traceUrl,
        processingDate,
        batchId,
      } = req.body || {};

      if (!userId || !productName || !quantity || !pricePerUnit) {
        return res.status(400).json({ success: false, message: 'Missing required fields' });
      }

      const processor = await resolveUser(userId);
      if (!processor) {
        return res.status(404).json({ success: false, message: 'Processor not found' });
      }

      const parsedRawBatchIds = Array.isArray(parentRawBatchIds)
        ? parentRawBatchIds.filter(Boolean)
        : [];
      const resolvedParents: any[] = [];

      for (const rawId of parsedRawBatchIds) {
        const parentBatch = await resolveBatch(rawId);
        if (!parentBatch) {
          return res.status(404).json({ success: false, message: `Raw batch ${rawId} not found.` });
        }
        resolvedParents.push(parentBatch);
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
        current_owner_id: processor.id,
        stage: 'PROCESSOR',
        quantity: qty,
        original_quantity: qty,
        remaining_quantity: qty,
        price_per_unit: parseFloat(pricePerUnit),
        status: 'IN_STOCK',
        image_path: productImage || null,
        qr_code_path: finalQrCodeUrl,
        trace_url: finalTraceUrl,
      });

      for (const rawBatch of resolvedParents) {
        const used =
          Number(rawBatch.remaining_quantity) > 0
            ? Number(rawBatch.remaining_quantity)
            : Number(rawBatch.quantity);
        await BatchRepo.updateById(rawBatch.id, { remaining_quantity: 0 });
        await BatchLineageRepo.create({
          parent_batch_id: rawBatch.id,
          child_batch_id: created.id,
          quantity_used: used > 0 ? used : qty,
        });
      }

      const procRecord = await ProcessingRecordRepo.create({
        processor_id: processor.id,
        output_batch_id: created.id,
        processing_quantity: qty,
        processing_status: 'COMPLETED',
        processing_date: processingDate
          ? new Date(processingDate).toISOString()
          : new Date().toISOString(),
      });

      await BatchEventRepo.create({
        batch_id: created.id,
        sender_id: processor.id,
        event_type: 'CREATED',
        event_details: {
          itemType: 'PROCESSED',
          processingDate: procRecord.processing_date,
          parentBatchIds: resolvedParents.map((p) => p.id),
        },
      });

      const [enriched] = await enrichBatchesWithLineage([{ ...created, product, owner: processor }]);
      return res.status(201).json({ success: true, data: enriched });
    } catch (err) {
      console.error('POST /api/v1/processor/inventory error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
