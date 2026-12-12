import type { NextApiRequest, NextApiResponse } from 'next';
import { verifyRazorpaySignature } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const { razorpayPaymentId, razorpayOrderId, razorpaySignature, factoryId } = req.body || {};
    if (!razorpayPaymentId) {
      return res.status(400).json({ success: false, message: 'razorpayPaymentId is required' });
    }

    if (!verifyRazorpaySignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
      return res.status(400).json({ success: false, message: 'Invalid Razorpay payment signature' });
    }

    const orderNumber = `ORD-2026-${Math.floor(10000 + Math.random() * 90000)}`;
    return res.json({
      success: true,
      data: {
        orderNumber,
        paymentId: razorpayPaymentId,
        paymentStatus: 'PAID & ESCROW LOCKED',
        factoryId,
      },
    });
  } catch (err: any) {
    console.error('POST /api/v1/processor/marketplace/payment/verify error:', err);
    return res
      .status(500)
      .json({ success: false, message: err?.message || 'Payment verification failed' });
  }
}
