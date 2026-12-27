import type { NextApiRequest, NextApiResponse } from 'next';
import { getServerSession } from 'next-auth/next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import {
  MAX_AADHAAR_PDF_BYTES,
  MAX_PROFILE_PHOTO_BYTES,
} from '@/utils/profileValidation';
import { authOptions } from '../auth/[...nextauth]';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

const PROFILE_BUCKET = process.env.SUPABASE_PROFILE_BUCKET || 'profile-photos';
const KYC_BUCKET = process.env.SUPABASE_KYC_BUCKET || 'kyc-documents';
const DEFAULT_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'seed2shelf-uploads';

async function ensureBucket(
  bucket: string,
  options: { public: boolean; fileSizeLimit?: number; allowedMimeTypes?: string[] }
) {
  const { error } = await supabaseAdmin.storage.createBucket(bucket, options);
  if (error && !error.message?.toLowerCase().includes('already exists')) {
    throw error;
  }
}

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

    const uploadType = String(type).toLowerCase();
    const userRole = (session.user.role || 'farmer').toLowerCase();
    const rawDataUri = String(file);

    // 1. Aadhaar KYC PDF upload (max 2 MB, PDF only)
    if (uploadType === 'aadhaar_pdf' || uploadType === 'aadhaar') {
      const pdfMatch = rawDataUri.match(/^data:application\/pdf(?:;[^;,]+)*;base64,(.+)$/i);
      if (!pdfMatch) {
        return res
          .status(400)
          .json({ message: 'Aadhaar document must be a valid PDF file.' });
      }

      const fileBuffer = Buffer.from(pdfMatch[1], 'base64');
      if (fileBuffer.length === 0) {
        return res.status(400).json({ message: 'Uploaded PDF is empty.' });
      }
      if (fileBuffer.length > MAX_AADHAAR_PDF_BYTES) {
        return res
          .status(400)
          .json({ message: 'Aadhaar PDF must not exceed 2 MB.' });
      }
      if (fileBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        return res
          .status(400)
          .json({ message: 'Invalid PDF file content.' });
      }

      const storagePath = `kyc/${userRole}/${session.user.id}/aadhaar_${Date.now()}.pdf`;

      let uploadRes = await supabaseAdmin.storage
        .from(KYC_BUCKET)
        .upload(storagePath, fileBuffer, {
          contentType: 'application/pdf',
          upsert: true,
        });

      if (uploadRes.error && uploadRes.error.message?.toLowerCase().includes('not found')) {
        await ensureBucket(KYC_BUCKET, {
          public: false,
          fileSizeLimit: MAX_AADHAAR_PDF_BYTES,
          allowedMimeTypes: ['application/pdf'],
        });
        uploadRes = await supabaseAdmin.storage
          .from(KYC_BUCKET)
          .upload(storagePath, fileBuffer, {
            contentType: 'application/pdf',
            upsert: true,
          });
      }

      if (uploadRes.error) {
        return res
          .status(500)
          .json({ message: uploadRes.error.message || 'KYC PDF upload failed' });
      }

      const { data: signedData, error: signedErr } = await supabaseAdmin.storage
        .from(KYC_BUCKET)
        .createSignedUrl(storagePath, 3600);

      if (signedErr) {
        return res.status(500).json({ message: signedErr.message || 'Failed to sign PDF URL' });
      }

      return res.status(200).json({
        url: signedData.signedUrl,
        path: storagePath,
        sizeBytes: fileBuffer.length,
        mimeType: 'application/pdf',
      });
    }

    // 2. Profile photo & general image uploads
    const match = rawDataUri.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) {
      return res
        .status(400)
        .json({ message: 'Invalid image format. Must be base64 data URI.' });
    }

    const rawExt = match[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const contentType = ALLOWED_IMAGE_MIME[rawExt];
    if (!contentType) {
      return res
        .status(400)
        .json({ message: 'Unsupported image format. Allowed: JPG, PNG, WebP, GIF.' });
    }

    const fileBuffer = Buffer.from(match[2], 'base64');
    if (fileBuffer.length === 0) {
      return res.status(400).json({ message: 'Uploaded image is empty.' });
    }

    const isProfilePhoto = uploadType === 'profile';
    if (isProfilePhoto && fileBuffer.length > MAX_PROFILE_PHOTO_BYTES) {
      return res
        .status(400)
        .json({ message: 'Profile photo must not exceed 1 MB.' });
    }

    const targetBucket = isProfilePhoto ? PROFILE_BUCKET : DEFAULT_BUCKET;
    const folder = isProfilePhoto
      ? `profiles/${userRole}/${session.user.id}`
      : `uploads/${userRole}/${session.user.id}`;
    const storagePath = `${folder}/${uploadType}_${Date.now()}.${ext}`;

    let uploadRes = await supabaseAdmin.storage
      .from(targetBucket)
      .upload(storagePath, fileBuffer, { contentType, upsert: true });

    if (uploadRes.error && uploadRes.error.message?.toLowerCase().includes('not found')) {
      await ensureBucket(
        targetBucket,
        isProfilePhoto
          ? {
              public: true,
              fileSizeLimit: MAX_PROFILE_PHOTO_BYTES,
              allowedMimeTypes: Object.values(ALLOWED_IMAGE_MIME),
            }
          : { public: true }
      );
      uploadRes = await supabaseAdmin.storage
        .from(targetBucket)
        .upload(storagePath, fileBuffer, { contentType, upsert: true });
    }

    if (uploadRes.error) {
      return res.status(500).json({ message: uploadRes.error.message || 'Storage upload failed' });
    }

    const { data: publicUrlData } = supabaseAdmin.storage
      .from(targetBucket)
      .getPublicUrl(storagePath);

    return res.status(200).json({
      url: publicUrlData.publicUrl,
      path: storagePath,
      sizeBytes: fileBuffer.length,
      mimeType: contentType,
    });
  } catch (error: any) {
    console.error('Supabase upload error:', error);
    return res.status(500).json({ message: error?.message || 'Failed to upload file' });
  }
}
