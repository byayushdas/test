import type { NextApiRequest, NextApiResponse } from 'next';
import { getFullTrace } from '@/server/traceability';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const id = req.query.id as string;
    const trace = await getFullTrace(id);
    if (!trace) {
      return res.status(404).json({ success: false, message: 'Batch not found' });
    }
    return res.json({ success: true, data: trace });
  } catch (err) {
    console.error('GET /api/v1/batches/[id]/trace error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
