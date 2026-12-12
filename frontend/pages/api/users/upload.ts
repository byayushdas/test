import type { NextApiRequest, NextApiResponse } from 'next';
import { getServerSession } from 'next-auth/next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { authOptions } from '../auth/[...nextauth]';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

const ALLOWED_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const session = await getServerSession(req, res, authOptions);
  if (!session) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  try {
    const { file, type } = req.body || {};
    if (!file || !type) {
      return res.status(400).json({ message: 'Missing file or type parameter' });
    }

    const match = String(file).match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) {
      return res
        .status(400)
        .json({ message: 'Invalid image format. Must be base64 data URI.' });
    }

    const rawExt = match[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const contentType = ALLOWED_MIME[rawExt] || `image/${ext}`;
    const fileBuffer = Buffer.from(match[2], 'base64');

    const isKycType =
      String(type).startsWith('aadhaar') ||
      String(type).includes('kyc') ||
      type === 'pan' ||
      type === 'document';
    const userRole = (session.user.role || 'farmer').toLowerCase();
    const folder = isKycType ? `kyc/${userRole}/${session.user.id}` : `profiles/${userRole}/${session.user.id}`;
    const storagePath = `${folder}/${type}_${Date.now()}.${ext}`;
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'seed2shelf-uploads';

    let uploadRes = await supabaseAdmin.storage
      .from(bucket)
      .upload(storagePath, fileBuffer, { contentType, upsert: true });

    if (uploadRes.error && uploadRes.error.message?.toLowerCase().includes('not found')) {
      await supabaseAdmin.storage.createBucket(bucket, { public: true });
      uploadRes = await supabaseAdmin.storage
        .from(bucket)
        .upload(storagePath, fileBuffer, { contentType, upsert: true });
    }

    if (uploadRes.error) {
      return res.status(500).json({ message: uploadRes.error.message || 'Storage upload failed' });
    }

    const { data: publicUrlData } = supabaseAdmin.storage.from(bucket).getPublicUrl(storagePath);

    return res.status(200).json({
      url: publicUrlData.publicUrl,
      path: storagePath,
    });
  } catch (error: any) {
    console.error('Supabase upload error:', error);
    return res.status(500).json({ message: error?.message || 'Failed to upload file' });
  }
}
