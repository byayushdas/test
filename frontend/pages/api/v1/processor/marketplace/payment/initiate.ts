import type { NextApiRequest, NextApiResponse } from 'next';
import { getRazorpayClient } from '@/server/supplyChain';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const { totalAmount } = req.body || {};
    if (!totalAmount || totalAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Valid totalAmount required' });
    }

    const { keyId, client } = getRazorpayClient();
    const amountInPaisa = Math.round(parseFloat(totalAmount) * 100);
    const order = await client.orders.create({
      amount: amountInPaisa,
      currency: 'INR',
      receipt: `rcpt_proc_${Date.now()}`,
      payment_capture: true,
    });

    return res.json({
      success: true,
      data: {
        keyId,
        orderId: order.id,
        amount: totalAmount,
        currency: 'INR',
      },
    });
  } catch (err: any) {
    console.error('POST /api/v1/processor/marketplace/payment/initiate error:', err);
    return res
      .status(500)
      .json({ success: false, message: err?.message || 'Failed to initiate Razorpay payment' });
  }
}
