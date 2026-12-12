import type { NextApiRequest, NextApiResponse } from 'next';
import { verifyRazorpaySignature } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const {
      razorpay_order_id,
      razorpayOrderId,
      razorpay_payment_id,
      razorpayPaymentId,
      razorpay_signature,
      razorpaySignature,
      amount,
    } = req.body || {};

    const orderId = razorpay_order_id || razorpayOrderId;
    const paymentId = razorpay_payment_id || razorpayPaymentId;
    const signature = razorpay_signature || razorpaySignature;

    if (!paymentId) {
      return res
        .status(400)
        .json({ success: false, message: 'Payment ID is required for verification' });
    }

    if (!verifyRazorpaySignature(orderId, paymentId, signature)) {
      return res.status(400).json({ success: false, message: 'Invalid payment signature' });
    }

    const orderNumber = `ORD-2026-${Math.floor(10000 + Math.random() * 90000)}`;
    return res.json({
      success: true,
      message: 'Payment verified and Escrow Locked',
      orderNumber,
      orderId: orderNumber,
      paymentId,
      paymentStatus: 'PAID & ESCROW LOCKED',
      amount: amount || 0,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('Verify Razorpay Payment Error:', err);
    return res.status(500).json({
      success: false,
      message: err?.message || 'Payment verification failed',
    });
  }
}
