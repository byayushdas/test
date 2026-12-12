import type { NextApiRequest, NextApiResponse } from 'next';
import { NotificationRepo } from '@/server/dbModels';
import { resolveUser } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const userId = (req.body?.userId || req.query?.userId) as string | undefined;
    if (!userId) return res.status(400).json({ success: false, message: 'userId required' });

    const user = await resolveUser(userId);
    if (!user) return res.json({ success: true });

    await NotificationRepo.markAllAsRead(user.id);
    return res.json({ success: true });
  } catch (err) {
    console.error('PUT /api/v1/notifications/read-all error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
