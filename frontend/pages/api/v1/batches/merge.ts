import type { NextApiRequest, NextApiResponse } from 'next';
import { TraceabilityError, mergeBatches } from '@/server/traceability';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const {
      actorId,
      userId,
      parentBatchIds,
      productName,
      category,
      outputQuantity,
      pricePerUnit,
      processingDate,
      notes,
      imagePath,
      batchCode,
    } = req.body || {};

    const resolvedActorId = actorId || userId;
    if (!resolvedActorId || !Array.isArray(parentBatchIds) || !productName || !outputQuantity) {
      return res.status(400).json({
        success: false,
        message: 'actorId, parentBatchIds (>= 2), productName, and outputQuantity are required.',
      });
    }

    const result = await mergeBatches({
      actorId: String(resolvedActorId),
      parentBatchIds: parentBatchIds.map(String),
      productName: String(productName),
      category: category ? String(category) : undefined,
      outputQuantity: Number(outputQuantity),
      pricePerUnit: Number(pricePerUnit || 0),
      processingDate,
      notes,
      imagePath,
      batchCode,
    });

    return res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    if (err instanceof TraceabilityError) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    console.error('POST /api/v1/batches/merge error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
