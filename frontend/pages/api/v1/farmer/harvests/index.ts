import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { BatchEventRepo, BatchRepo, FarmerProfileRepo } from '@/server/dbModels';
import {
  enrichBatchesWithLineage,
  findOrCreateProduct,
  formatBatch,
  resolveUser,
} from '@/server/supplyChain';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'POST') {
    try {
      const {
        userId,
        cropName,
        category,
        quantity,
        pricePerKg,
        harvestDate,
        cultivationDate,
        cropVariety,
        qualityGrade,
        certificationDetails,
        farmLocation,
        cropImage,
        qrCode,
        traceUrl,
        batchId,
      } = req.body || {};

      if (!userId || !cropName || !quantity || !pricePerKg) {
        return res.status(400).json({ success: false, message: 'Missing required fields' });
      }

      const farmer = await resolveUser(userId);
      if (!farmer) {
        return res.status(404).json({ success: false, message: 'Farmer not found' });
      }

      const farmerProfile = await FarmerProfileRepo.findByUserId(farmer.id);
      const originFarmLocation =
        farmLocation ||
        farmerProfile?.formatted_address ||
        farmerProfile?.farm_location ||
        null;

      const product = await findOrCreateProduct(cropName, category || 'General', 'kg');
      const qty = parseFloat(quantity);
      const parsedPrice = parseFloat(pricePerKg);
      const formattedHarvestDate = harvestDate
        ? new Date(harvestDate).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0];
      const formattedCultivationDate = cultivationDate
        ? new Date(cultivationDate).toISOString().split('T')[0]
        : null;

      const certJson =
        certificationDetails && typeof certificationDetails === 'object'
          ? certificationDetails
          : certificationDetails
            ? { summary: String(certificationDetails) }
            : {};

      const created = await BatchRepo.create({
        ...(batchId ? { batch_code: batchId } : {}),
        product_id: product.id,
        current_owner_id: farmer.id,
        origin_farmer_id: farmer.id,
        origin_farm_location: originFarmLocation,
        crop_variety: cropVariety || null,
        cultivation_date: formattedCultivationDate,
        quality_grade: qualityGrade || null,
        certification_details: certJson,
        batch_type: 'ORIGINAL',
        stage: 'FARMER',
        quantity: qty,
        original_quantity: qty,
        remaining_quantity: qty,
        price_per_unit: parsedPrice,
        harvest_date: formattedHarvestDate,
        status: 'UNLISTED',
        image_path: cropImage || null,
        qr_code_path: qrCode || null,
        trace_url: traceUrl || null,
      });

      await BatchEventRepo.create({
        batch_id: created.id,
        sender_id: farmer.id,
        actor_role: 'FARMER',
        location: originFarmLocation,
        quantity_transferred: qty,
        event_type: 'CREATED',
        event_details: {
          itemType: 'RAW',
          batchType: 'ORIGINAL',
          cropName: product.product_name,
          category: product.category,
          cropVariety: cropVariety || null,
          cultivationDate: formattedCultivationDate,
          harvestDate: formattedHarvestDate,
          qualityGrade: qualityGrade || null,
          certificationDetails: certJson,
          farmerName: farmer.name,
          farmerUniqueId: farmer.unique_id,
        },
      });

      return res.status(201).json({
        success: true,
        data: formatBatch({ ...created, product, owner: farmer }),
      });
    } catch (err) {
      console.error('POST /api/v1/farmer/harvests error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  if (req.method === 'GET') {
    try {
      const userId = req.query.userId as string | undefined;
      if (!userId) return res.status(400).json({ success: false, message: 'userId required' });

      const farmer = await resolveUser(userId);
      if (!farmer) return res.json({ success: true, data: [] });

      const { data: batches, error } = await supabaseAdmin
        .from('batches')
        .select('*, product:products(*), owner:profiles!batches_current_owner_id_fkey(id, name, unique_id, role)')
        .eq('current_owner_id', farmer.id)
        .eq('stage', 'FARMER')
        .order('created_at', { ascending: false });

      if (error) throw error;
      const enriched = await enrichBatchesWithLineage(batches || []);
      return res.json({ success: true, data: enriched });
    } catch (err) {
      console.error('GET /api/v1/farmer/harvests error:', err);
      return res.status(500).json({ success: false, message: 'Internal server error' });
    }
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
