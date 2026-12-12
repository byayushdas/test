import type { NextApiRequest, NextApiResponse } from 'next';
import { handleOrderAction } from '@/server/routeHandlers';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  return handleOrderAction(req, res, 'receive', 'DISTRIBUTOR', true);
}
