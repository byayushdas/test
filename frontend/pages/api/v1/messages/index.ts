import type { NextApiRequest, NextApiResponse } from 'next';
import { MessageRepo } from '@/server/dbModels';
import { resolveUser } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const { userId, otherUserId } = req.query;
      if (!userId || !otherUserId) {
        return res
          .status(400)
          .json({ success: false, message: 'userId and otherUserId required' });
      }
      const [userA, userB] = await Promise.all([
        resolveUser(String(userId)),
        resolveUser(String(otherUserId)),
      ]);
      if (!userA || !userB) return res.json({ success: true, data: [] });

      const messages = await MessageRepo.findConversation(userA.id, userB.id);
      return res.json({ success: true, data: messages });
    } catch (err) {
      console.error('GET /api/v1/messages error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { senderId, receiverId, content } = req.body || {};
      if (!senderId || !receiverId || !content?.trim()) {
        return res
          .status(400)
          .json({ success: false, message: 'senderId, receiverId, and content are required' });
      }

      const [sender, receiver] = await Promise.all([
        resolveUser(String(senderId)),
        resolveUser(String(receiverId)),
      ]);
      if (!sender || !receiver) {
        return res.status(404).json({ success: false, message: 'Sender or receiver not found' });
      }

      const created = await MessageRepo.create({
        sender_id: sender.id,
        receiver_id: receiver.id,
        content: String(content).trim(),
      });
      return res.status(201).json({ success: true, data: created });
    } catch (err) {
      console.error('POST /api/v1/messages error:', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
