import type { NextApiRequest, NextApiResponse } from 'next';
import { NotificationRepo } from '@/server/dbModels';
import { resolveUser } from '@/server/supplyChain';

export function formatNotification(n: any) {
  return {
    _id: n.id,
    id: n.id,
    userId: n.user_id,
    title: n.title,
    message: n.message,
    type: n.type,
    isRead: n.is_read,
    is_read: n.is_read,
    link: n.link,
    createdAt: n.created_at,
  };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const userId = req.query.userId as string | undefined;
    if (!userId) return res.status(400).json({ success: false, message: 'userId required' });

    const user = await resolveUser(userId);
    if (!user) return res.json({ success: true, data: [] });

    const notifs = await NotificationRepo.findByUserId(user.id);
    return res.json({ success: true, data: notifs.slice(0, 20).map(formatNotification) });
  } catch (err) {
    console.error('GET /api/v1/notifications error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}
