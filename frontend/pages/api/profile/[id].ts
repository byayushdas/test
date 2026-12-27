import type { NextApiRequest, NextApiResponse } from 'next';
import { ProfileValidationError, getFullProfile, updateFullProfile } from '@/server/supplyChain';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const userId = req.query.id as string;

  if (req.method === 'GET') {
    try {
      const fullProfile = await getFullProfile(userId);
      if (!fullProfile) {
        return res.status(404).json({ message: 'User not found' });
      }
      return res.status(200).json({ success: true, data: fullProfile });
    } catch (error) {
      console.error('GET /api/profile/[id] error:', error);
      return res.status(500).json({ message: 'Internal server error' });
    }
  }

  if (req.method === 'PUT') {
    try {
      const updated = await updateFullProfile(userId, req.body || {});
      if (!updated) {
        return res.status(404).json({ message: 'User not found' });
      }
      return res.status(200).json({ success: true, data: updated });
    } catch (error: any) {
      if (error instanceof ProfileValidationError) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      console.error('PUT /api/profile/[id] error:', error);
      return res.status(500).json({
        message: 'Internal server error',
        detail: error?.message,
        errorType: error?.name,
      });
    }
  }

  return res.status(405).json({ message: 'Method not allowed' });
}
