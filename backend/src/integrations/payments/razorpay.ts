import Razorpay from 'razorpay';
import crypto from 'crypto';
import { ENV } from '../../config/env';

export class RazorpayIntegration {
  private instance: Razorpay;

  constructor() {
    this.instance = new Razorpay({
      key_id: ENV.RAZORPAY.KEY_ID,
      key_secret: ENV.RAZORPAY.KEY_SECRET,
    });
  }

  /**
   * Create an order in Razorpay (amount in paise)
   */
  async createOrder(params: {
    amountINR: number;
    receipt: string;
    notes?: Record<string, string>;
  }) {
    const amountInPaise = Math.round(params.amountINR * 100);

    const options = {
      amount: amountInPaise,
      currency: 'INR',
      receipt: params.receipt,
      notes: params.notes || {},
    };

    return await this.instance.orders.create(options);
  }

  /**
   * Cryptographically verify payment signature
   */
  verifyPaymentSignature(params: {
    orderId: string;
    paymentId: string;
    signature: string;
  }): boolean {
    const body = `${params.orderId}|${params.paymentId}`;
    const expectedSignature = crypto
      .createHmac('sha256', ENV.RAZORPAY.KEY_SECRET)
      .update(body.toString())
      .digest('hex');

    return expectedSignature === params.signature;
  }

  /**
   * Verify webhook signature
   */
  verifyWebhookSignature(payload: string, webhookSignature: string): boolean {
    const expectedSignature = crypto
      .createHmac('sha256', ENV.RAZORPAY.WEBHOOK_SECRET)
      .update(payload)
      .digest('hex');

    return expectedSignature === webhookSignature;
  }
}

export const razorpayService = new RazorpayIntegration();
