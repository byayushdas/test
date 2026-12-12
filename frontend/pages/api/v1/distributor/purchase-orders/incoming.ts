import type { NextApiRequest, NextApiResponse } from 'next';
import { handleOrdersList } from '@/server/routeHandlers';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  return handleOrdersList(req, res, 'seller_id', 'DISTRIBUTOR', true);
}
