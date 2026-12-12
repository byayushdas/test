import type { NextApiRequest, NextApiResponse } from 'next';
import { BatchRepo, ProcessingRecordRepo } from '@/server/dbModels';
import { enrichBatchesWithLineage, resolveBatch } from '@/server/supplyChain';
import type { ProcessingStatus } from '@/types/database';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const { processingStatus, remainingStock, processingQuantity, sentForProcessingDate } =
      req.body || {};
    const item = await resolveBatch(req.query.id as string);
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });

    const updated =
      remainingStock !== undefined
        ? await BatchRepo.updateById(item.id, {
            remaining_quantity: Math.max(0, Number(remainingStock)),
          })
        : item;

    const procQty = Number(processingQuantity || item.quantity);
    if (procQty > 0) {
      const sqlProcStatus: ProcessingStatus =
        processingStatus === 'Fully Processed'
          ? 'COMPLETED'
          : processingStatus === 'Sent for Processing'
            ? 'IN_PROGRESS'
            : 'PENDING';
      await ProcessingRecordRepo.create({
        processor_id: item.current_owner_id,
        output_batch_id: item.id,
        processing_quantity: procQty,
        processing_status: sqlProcStatus,
        processing_date: sentForProcessingDate
          ? new Date(sentForProcessingDate).toISOString()
          : new Date().toISOString(),
      });
    }

    const [enriched] = await enrichBatchesWithLineage([{ ...item, ...updated }]);
    return res.json({ success: true, data: enriched });
  } catch (err) {
    console.error('PUT /api/v1/processor/inventory/[id]/processing-status error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
