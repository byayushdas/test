import type { NextApiRequest, NextApiResponse } from 'next';
import { getSupabaseAdmin } from '@/lib/supabaseServer';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from('products').select('id').limit(1);
    if (error) {
      return res.status(500).json({
        status: 'error',
        database: 'supabase',
        message: error.message,
        timestamp: new Date(),
      });
    }
    return res.status(200).json({ status: 'ok', database: 'supabase', timestamp: new Date() });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      database: 'supabase',
      message: err?.message || 'Supabase health check failed',
      timestamp: new Date(),
    });
  }
}
