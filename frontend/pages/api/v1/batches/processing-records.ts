import type { NextApiRequest, NextApiResponse } from 'next';
import { ProcessingRecordRepo } from '@/server/dbModels';
import { resolveUser } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const processorId = req.query.processorId as string | undefined;
    if (!processorId) {
      const records = await ProcessingRecordRepo.findAll();
      return res.json({ success: true, data: records });
    }
    const user = await resolveUser(processorId);
    if (!user) return res.json({ success: true, data: [] });
    const records = await ProcessingRecordRepo.findByProcessorId(user.id);
    return res.json({ success: true, data: records });
  } catch (err) {
    console.error('GET /api/v1/batches/processing-records error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
