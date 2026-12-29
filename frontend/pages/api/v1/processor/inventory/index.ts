import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import {
  BatchEventRepo,
  BatchRepo,
  ProcessingRecordRepo,
} from '@/server/dbModels';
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
        productImage,
        qrCodeUrl,
        traceUrl,
        processingDate,
        batchId,
        notes,
      } = req.body || {};

      if (!userId || !productName || !quantity || !pricePerUnit) {
        return res.status(400).json({ success: false, message: 'Missing required fields' });
      }

      const processor = await resolveUser(userId);
      if (!processor) {
        return res.status(404).json({ success: false, message: 'Processor not found' });
      }

      const parsedRawBatchIds = Array.isArray(parentRawBatchIds)
        ? Array.from(new Set(parentRawBatchIds.filter(Boolean).map(String)))
        : [];

      // Case 1: Physical Merge (2+ batches -> generates NEW Batch ID with full parent lineage)
      if (parsedRawBatchIds.length >= 2) {
        const mergedTrace = await mergeBatches({
          actorId: processor.id,
          parentBatchIds: parsedRawBatchIds,
          productName,
          category,
          outputQuantity: parseFloat(quantity),
          pricePerUnit: parseFloat(pricePerUnit),
          processingDate,
          notes,
          imagePath: productImage || null,
          batchCode: batchId,
        });

        const mergedBatchRow = await resolveBatch(mergedTrace?.batch?.id);
        const [enriched] = await enrichBatchesWithLineage(mergedBatchRow ? [mergedBatchRow] : []);
        return res.status(201).json({ success: true, data: enriched, trace: mergedTrace });
      }

      // Case 2: Single-batch processing (1 batch -> Batch ID MUST remain unchanged!)
      if (parsedRawBatchIds.length === 1) {
        const existingBatch = await resolveBatch(parsedRawBatchIds[0]);
        if (!existingBatch) {
          return res.status(404).json({ success: false, message: 'Source batch not found' });
        }
        if (existingBatch.current_owner_id !== processor.id) {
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

        const procDateIso = processingDate
          ? new Date(processingDate).toISOString()
          : new Date().toISOString();

        await ProcessingRecordRepo.create({
          processor_id: processor.id,
          actor_role: 'PROCESSOR',
          output_batch_id: existingBatch.id,
          input_quantity: inputQty,
          processing_quantity: outQty,
          processing_loss: loss,
          transformation_notes: notes || null,
          processing_status: 'COMPLETED',
          processing_date: procDateIso,
        });

        await BatchEventRepo.create({
          batch_id: existingBatch.id,
          sender_id: processor.id,
          actor_role: 'PROCESSOR',
          quantity_transferred: outQty,
          event_type: 'PROCESSED',
          event_details: {
            itemType: 'PROCESSED',
            batchCode: existingBatch.batch_code,
            productName: product.product_name,
            inputQuantity: inputQty,
            outputQuantity: outQty,
            processingLoss: loss,
            processingDate: procDateIso,
            notes: notes || null,
          },
        });

        const refreshed = await resolveBatch(updated.id);
        const [enriched] = await enrichBatchesWithLineage(refreshed ? [refreshed] : []);
        return res.status(200).json({ success: true, data: enriched });
      }

      // Case 3: Standalone entry (no parent batch)
      const product = await findOrCreateProduct(productName, category || 'Processed Goods', 'kg');
      const qty = parseFloat(quantity);
      const created = await BatchRepo.create({
        ...(batchId ? { batch_code: batchId } : {}),
        product_id: product.id,
        current_owner_id: processor.id,
        batch_type: 'ORIGINAL',
        stage: 'PROCESSOR',
        quantity: qty,
        original_quantity: qty,
        remaining_quantity: qty,
        price_per_unit: parseFloat(pricePerUnit),
        status: 'IN_STOCK',
        image_path: productImage || null,
        qr_code_path: qrCodeUrl || null,
        trace_url: traceUrl || null,
      });

      await ProcessingRecordRepo.create({
        processor_id: processor.id,
        actor_role: 'PROCESSOR',
        output_batch_id: created.id,
        input_quantity: qty,
        processing_quantity: qty,
        processing_loss: 0,
        processing_status: 'COMPLETED',
        processing_date: processingDate
          ? new Date(processingDate).toISOString()
          : new Date().toISOString(),
      });

      await BatchEventRepo.create({
        batch_id: created.id,
        sender_id: processor.id,
        actor_role: 'PROCESSOR',
        quantity_transferred: qty,
        event_type: 'CREATED',
        event_details: { itemType: 'PROCESSED' },
      });

      const [enriched] = await enrichBatchesWithLineage([{ ...created, product, owner: processor }]);
      return res.status(201).json({ success: true, data: enriched });
    } catch (err: any) {
      if (err instanceof TraceabilityError) {
        return res.status(err.statusCode).json({ success: false, message: err.message });
      }
      console.error('POST /api/v1/processor/inventory error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
