import type { NextApiRequest, NextApiResponse } from 'next';
import { handleMarketplaceGet } from '@/server/routeHandlers';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  return handleMarketplaceGet(req, res, 'DISTRIBUTOR');
}
