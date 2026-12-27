import type { NextApiRequest, NextApiResponse } from 'next';
import {
  extractBranchCodeFromIfsc,
  isValidIndianIfsc,
  sanitizeIfscInput,
} from '@/utils/profileValidation';

interface RazorpayIfscResponse {
  IFSC: string;
  BANK: string;
  BRANCH: string;
  ADDRESS?: string;
  CITY?: string;
  DISTRICT?: string;
  STATE?: string;
  MICR?: string;
  BANKCODE?: string;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  const rawCode = String(req.query.code || '');
  const ifsc = sanitizeIfscInput(rawCode);

  if (!isValidIndianIfsc(ifsc)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid Indian IFSC format. Expected 11 characters (e.g. SBIN0001234).',
    });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    const upstream = await fetch(`https://ifsc.razorpay.com/${ifsc}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);

    if (upstream.status === 404) {
      return res.status(404).json({
        success: false,
        message: `IFSC code ${ifsc} was not found in the RBI directory.`,
      });
    }

    if (!upstream.ok) {
      return res.status(502).json({
        success: false,
        message: 'Failed to look up IFSC code from bank directory.',
      });
    }

    const payload = (await upstream.json()) as RazorpayIfscResponse;
    const branchCode = extractBranchCodeFromIfsc(payload.IFSC || ifsc);
    const branchLocation = [payload.BRANCH, payload.CITY || payload.DISTRICT, payload.STATE]
      .filter(Boolean)
      .join(', ');

    return res.status(200).json({
      success: true,
      data: {
        ifsc: payload.IFSC || ifsc,
        bankName: payload.BANK || '',
        branchName: payload.BRANCH || '',
        branchCode,
        branchLocation,
        address: payload.ADDRESS || '',
        city: payload.CITY || '',
        district: payload.DISTRICT || '',
        state: payload.STATE || '',
        micr: payload.MICR || '',
      },
    });
  } catch (err: any) {
    console.error('GET /api/bank/ifsc error:', err);
    return res.status(502).json({
      success: false,
      message: err?.name === 'AbortError' ? 'IFSC lookup timed out.' : 'Unable to reach IFSC lookup service.',
    });
  }
}
