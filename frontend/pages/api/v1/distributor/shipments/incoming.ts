import type { NextApiRequest, NextApiResponse } from 'next';
import { handleShipmentsList } from '@/server/routeHandlers';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  return handleShipmentsList(req, res, 'buyer_id', 'DISTRIBUTOR');
}
