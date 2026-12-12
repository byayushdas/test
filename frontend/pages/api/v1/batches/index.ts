import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { BatchEventRepo, BatchRepo, ProductRepo } from '@/server/dbModels';
import {
  enrichBatchesWithLineage,
  findOrCreateProduct,
  resolveUser,
  toSqlBatchStatus,
} from '@/server/supplyChain';
import type { SupplyChainStage } from '@/types/database';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const { ownerId, stage, status } = req.query;
      let query = supabaseAdmin
        .from('batches')
        .select('*, product:products(*), owner:profiles!batches_current_owner_id_fkey(id, name, unique_id, role)')
        .order('created_at', { ascending: false });

      if (ownerId) {
        const owner = await resolveUser(String(ownerId));
        if (!owner) return res.json({ success: true, data: [] });
        query = query.eq('current_owner_id', owner.id);
      }
      if (stage) query = query.eq('stage', String(stage).toUpperCase() as SupplyChainStage);
      if (status) query = query.eq('status', toSqlBatchStatus(String(status)));

      const { data, error } = await query;
      if (error) throw error;
      const enriched = await enrichBatchesWithLineage(data || []);
      return res.json({ success: true, data: enriched });
    } catch (err) {
      console.error('GET /api/v1/batches error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const {
        ownerId,
        current_owner_id,
        productName,
        product_id,
        category,
        unit,
        stage,
        quantity,
        pricePerUnit,
        price_per_unit,
        harvestDate,
        harvest_date,
        status,
        imagePath,
        image_path,
        qrCodePath,
        qr_code_path,
        traceUrl,
        trace_url,
        batchCode,
        batch_code,
      } = req.body || {};

      const owner = await resolveUser(ownerId || current_owner_id);
      if (!owner) return res.status(404).json({ success: false, message: 'Owner not found' });

      const qty = parseFloat(quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        return res
          .status(400)
          .json({ success: false, message: 'Valid positive quantity is required' });
      }

      let resolvedProductId = product_id;
      let product: any = null;
      if (resolvedProductId) {
        product = await ProductRepo.findById(resolvedProductId);
      } else if (productName) {
        product = await findOrCreateProduct(productName, category || 'General', unit || 'kg');
        resolvedProductId = product.id;
      }

      if (!resolvedProductId) {
        return res
          .status(400)
          .json({ success: false, message: 'product_id or productName is required' });
      }

      const resolvedStage = String(stage || owner.role || 'FARMER').toUpperCase() as SupplyChainStage;
      const created = await BatchRepo.create({
        ...(batchCode || batch_code ? { batch_code: batchCode || batch_code } : {}),
        product_id: resolvedProductId,
        current_owner_id: owner.id,
        stage: resolvedStage,
        quantity: qty,
        original_quantity: qty,
        remaining_quantity: qty,
        price_per_unit: parseFloat(pricePerUnit ?? price_per_unit ?? 0),
        harvest_date: harvestDate || harvest_date || null,
        status: status ? toSqlBatchStatus(status) : 'UNLISTED',
        image_path: imagePath || image_path || null,
        qr_code_path: qrCodePath || qr_code_path || null,
        trace_url: traceUrl || trace_url || null,
      });

      await BatchEventRepo.create({
        batch_id: created.id,
        sender_id: owner.id,
        event_type: 'CREATED',
        event_details: { stage: created.stage },
      });

      const [enriched] = await enrichBatchesWithLineage([{ ...created, product, owner }]);
      return res.status(201).json({ success: true, data: enriched });
    } catch (err) {
      console.error('POST /api/v1/batches error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
