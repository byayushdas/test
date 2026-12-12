import type { NextApiRequest, NextApiResponse } from 'next';
import { NotificationRepo } from '@/server/dbModels';
import { formatNotification } from '../index';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const notif = await NotificationRepo.updateById(req.query.id as string, { is_read: true });
    return res.json({ success: true, data: formatNotification(notif) });
  } catch (err) {
    console.error('PUT /api/v1/notifications/[id]/read error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
