import type { NextApiRequest, NextApiResponse } from 'next';
import { PublicProfileRepo } from '@/server/dbModels';
import type { UserRole } from '@/types/database';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const role = String(req.query.role || 'RETAILER').toUpperCase() as UserRole;
    const users = await PublicProfileRepo.findByRole(role);
    return res.json({ success: true, data: users });
  } catch (err) {
    console.error('GET /api/v1/users/by-role error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
