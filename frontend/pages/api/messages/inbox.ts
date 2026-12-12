import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { resolveUser } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    const userId = req.query.userId as string | undefined;
    if (!userId) {
      return res.status(400).json({ message: 'userId is required' });
    }

    const user = await resolveUser(userId);
    if (!user) return res.status(200).json([]);

    const { data, error } = await supabaseAdmin
      .from('messages')
      .select(
        `
        *,
        sender:profiles!messages_sender_id_fkey(id, name, role, unique_id),
        receiver:profiles!messages_receiver_id_fkey(id, name, role, unique_id)
        `
      )
      .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return res.status(200).json(data || []);
  } catch (error) {
    console.error('GET /api/messages/inbox error:', error);
    return res.status(500).json({ message: 'Failed to fetch inbox' });
  }
}
