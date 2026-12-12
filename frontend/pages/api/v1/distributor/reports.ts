import type { NextApiRequest, NextApiResponse } from 'next';
import { handleRoleReports } from '@/server/routeHandlers';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  return handleRoleReports(req, res, 'DISTRIBUTOR');
}
