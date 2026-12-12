import type { NextApiRequest, NextApiResponse } from 'next';
import { MessageRepo } from '@/server/dbModels';
import { resolveUser } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const { userId, otherUserId } = req.query;
      if (!userId || !otherUserId) {
        return res.status(400).json({ message: 'userId and otherUserId are required' });
      }
      const [userA, userB] = await Promise.all([
        resolveUser(String(userId)),
        resolveUser(String(otherUserId)),
      ]);
      if (!userA || !userB) return res.status(200).json([]);

      const messages = await MessageRepo.findConversation(userA.id, userB.id);
      return res.status(200).json(messages);
    } catch (error) {
      console.error('GET /api/messages error:', error);
      return res.status(500).json({ message: 'Failed to fetch messages' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { senderId, receiverId, content } = req.body || {};
      if (!senderId || !receiverId || !content?.trim()) {
        return res.status(400).json({ message: 'senderId, receiverId, and content are required' });
      }
      const [sender, receiver] = await Promise.all([
        resolveUser(String(senderId)),
        resolveUser(String(receiverId)),
      ]);
      if (!sender || !receiver) {
        return res.status(404).json({ message: 'Sender or receiver not found' });
      }

      const created = await MessageRepo.create({
        sender_id: sender.id,
        receiver_id: receiver.id,
        content: String(content).trim(),
      });
      return res.status(201).json(created);
    } catch (error) {
      console.error('POST /api/messages error:', error);
      return res.status(500).json({ message: 'Failed to send message' });
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}
