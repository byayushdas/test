import type { NextApiRequest, NextApiResponse } from 'next';
import { MessageRepo } from '@/server/dbModels';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const updated = await MessageRepo.updateById(req.query.id as string, { is_read: true });
    return res.json({ success: true, data: updated });
  } catch (err) {
    console.error('PUT /api/v1/messages/[id]/read error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
