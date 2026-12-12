import type { NextApiRequest, NextApiResponse } from 'next';
import { ProductRepo } from '@/server/dbModels';
import { findOrCreateProduct } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const category = req.query.category as string | undefined;
      const data = category
        ? await ProductRepo.findByCategory(category)
        : await ProductRepo.findAll({ orderBy: 'product_name', ascending: true });
      return res.json({ success: true, data });
    } catch (err) {
      console.error('GET /api/v1/products error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { productName, product_name, category, description, unit } = req.body || {};
      const name = productName || product_name;
      if (!name || !category) {
        return res
          .status(400)
          .json({ success: false, message: 'productName and category are required' });
      }
      const created = await findOrCreateProduct(name, category, unit || 'kg');
      if (description && !created.description) {
        const updated = await ProductRepo.updateById(created.id, { description });
        return res.status(201).json({ success: true, data: updated });
      }
      return res.status(201).json({ success: true, data: created });
    } catch (err) {
      console.error('POST /api/v1/products error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
