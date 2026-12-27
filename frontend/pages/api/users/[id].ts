import type { NextApiRequest, NextApiResponse } from 'next';
import { getServerSession } from 'next-auth/next';
import { ProfileValidationError, getFullProfile, updateFullProfile } from '@/server/supplyChain';
import { authOptions } from '../auth/[...nextauth]';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const userId = req.query.id as string;
  const session = await getServerSession(req, res, authOptions);

  if (req.method === 'GET') {
    try {
      const u = await getFullProfile(userId);
      if (!u) {
        return res.status(404).json({ message: 'User not found' });
      }

      return res.status(200).json({
        ...u,
        id: u._id || userId,
        email: u.email || '',
        role: u.role || 'FARMER',
        name: u.name || '',
      });
    } catch (error) {
      console.error('GET /api/users/[id] error:', error);
      return res.status(500).json({ message: 'Error fetching user profile' });
    }
  }

  if (req.method === 'PUT') {
    if (!session) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    try {
      const u = await updateFullProfile(userId, req.body || {});
      if (!u) {
        return res.status(404).json({ message: 'User not found' });
      }

      return res.status(200).json({
        ...u,
        id: u._id || userId,
        email: u.email || session.user.email,
        role: u.role || 'FARMER',
        name: u.name || req.body?.name || '',
      });
    } catch (error: any) {
      if (error instanceof ProfileValidationError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error('PUT /api/users/[id] error:', error);
      return res.status(500).json({ message: `Error updating profile: ${error?.message}` });
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}
