import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { BatchEventRepo, BatchRepo, ProcessingRecordRepo } from '@/server/dbModels';
import {
  enrichBatchesWithLineage,
  findOrCreateProduct,
  resolveBatch,
  resolveUser,
} from '@/server/supplyChain';
import { TraceabilityError, mergeBatches } from '@/server/traceability';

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
        productImage,
        qrCodeUrl,
        traceUrl,
        date,
        batchId,
        notes,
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
      const uniqueParents = Array.from(new Set(rawParentList.filter(Boolean)));

      // Case 1: Physical Merge (2+ batches -> generates NEW Batch ID with full parent lineage)
      if (uniqueParents.length >= 2) {
        const mergedTrace = await mergeBatches({
          actorId: distributor.id,
          parentBatchIds: uniqueParents,
          productName,
          category,
          outputQuantity: parseFloat(quantity),
          pricePerUnit: parseFloat(pricePerUnit),
          processingDate: date,
          notes,
          imagePath: productImage || null,
          batchCode: batchId,
        });

        const mergedBatchRow = await resolveBatch(mergedTrace?.batch?.id);
        const [enriched] = await enrichBatchesWithLineage(mergedBatchRow ? [mergedBatchRow] : []);
        return res.status(201).json({ success: true, data: enriched, trace: mergedTrace });
      }

      // Case 2: Single batch update/re-packaging prep -> keeps exact same Batch ID
      if (uniqueParents.length === 1) {
        const existingBatch = await resolveBatch(uniqueParents[0]);
        if (!existingBatch) {
          return res.status(404).json({ success: false, message: 'Source batch not found' });
        }
        if (existingBatch.current_owner_id !== distributor.id) {
          return res.status(403).json({ success: false, message: 'You do not own this batch' });
        }

        const outQty = parseFloat(quantity);
        const inputQty = Number(existingBatch.remaining_quantity || existingBatch.quantity);
        const loss = Math.max(0, Number((inputQty - outQty).toFixed(4)));
        const product = await findOrCreateProduct(
          productName,
          category || existingBatch.product?.category || 'Processed Goods',
          'kg'
        );

        const updated = await BatchRepo.updateById(existingBatch.id, {
          product_id: product.id,
          quantity: outQty,
          remaining_quantity: outQty,
          price_per_unit: parseFloat(pricePerUnit),
          status: 'IN_STOCK',
          ...(productImage ? { image_path: productImage } : {}),
        });

        await ProcessingRecordRepo.create({
          processor_id: distributor.id,
          actor_role: 'DISTRIBUTOR',
          output_batch_id: existingBatch.id,
          input_quantity: inputQty,
          processing_quantity: outQty,
          processing_loss: loss,
          transformation_notes: notes || null,
          processing_status: 'COMPLETED',
          processing_date: date ? new Date(date).toISOString() : new Date().toISOString(),
        });

        await BatchEventRepo.create({
          batch_id: existingBatch.id,
          sender_id: distributor.id,
          actor_role: 'DISTRIBUTOR',
          quantity_transferred: outQty,
          event_type: 'PROCESSED',
          event_details: {
            itemType: 'DISTRIBUTED',
            batchCode: existingBatch.batch_code,
            productName: product.product_name,
            inputQuantity: inputQty,
            outputQuantity: outQty,
            processingLoss: loss,
            notes: notes || null,
          },
        });

        const refreshed = await resolveBatch(updated.id);
        const [enriched] = await enrichBatchesWithLineage(refreshed ? [refreshed] : []);
        return res.status(200).json({ success: true, data: enriched });
      }

      // Case 3: Standalone entry
      const product = await findOrCreateProduct(productName, category || 'Processed Goods', 'kg');
      const qty = parseFloat(quantity);
      const created = await BatchRepo.create({
        ...(batchId ? { batch_code: batchId } : {}),
        product_id: product.id,
        current_owner_id: distributor.id,
        batch_type: 'ORIGINAL',
        stage: 'DISTRIBUTOR',
        quantity: qty,
        original_quantity: qty,
        remaining_quantity: qty,
        price_per_unit: parseFloat(pricePerUnit),
        harvest_date: date ? new Date(date).toISOString().split('T')[0] : null,
        status: 'IN_STOCK',
        image_path: productImage || null,
        qr_code_path: qrCodeUrl || null,
        trace_url: traceUrl || null,
      });

      await BatchEventRepo.create({
        batch_id: created.id,
        sender_id: distributor.id,
        actor_role: 'DISTRIBUTOR',
        quantity_transferred: qty,
        event_type: 'CREATED',
        event_details: { itemType: 'DISTRIBUTED' },
      });

      const [enriched] = await enrichBatchesWithLineage([{ ...created, product, owner: distributor }]);
      return res.status(201).json({ success: true, data: enriched });
    } catch (err: any) {
      if (err instanceof TraceabilityError) {
        return res.status(err.statusCode).json({ success: false, message: err.message });
      }
      console.error('POST /api/v1/distributor/inventory error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
