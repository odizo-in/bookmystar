import { z } from 'zod';

export const lockSlotSchema = z.object({
  body: z.object({
    creatorId: z.string().min(1, 'Valid creator ID is required'),
    scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date format must be YYYY-MM-DD'),
    scheduledTime: z.string().min(1, 'Time slot is required (e.g. 18:00 or 06:00 PM)'),
    callType: z.enum(['VIDEO', 'VOICE']).default('VIDEO'),
    durationMinutes: z.number().int().refine((val) => [10, 15, 30, 60].includes(val), {
      message: 'Duration must be 10, 15, 30, or 60 minutes',
    }),
  }),
});

export const checkoutSchema = z.object({
  body: z.object({
    creatorId: z.string().min(1, 'Valid creator ID is required'),
    scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date format must be YYYY-MM-DD'),
    scheduledTime: z.string().min(1, 'Time slot is required'),
    callType: z.enum(['VIDEO', 'VOICE']),
    durationMinutes: z.number().int().refine((val) => [10, 15, 30, 60].includes(val)),
    paymentMethod: z.string().default('upi'),
    notes: z.string().optional(),
  }),
});

export const verifyPaymentSchema = z.object({
  body: z.object({
    bookingId: z.string().min(1, 'Valid booking ID is required'),
    orderId: z.string().min(1, 'Order ID is required'),
    paymentId: z.string().min(1, 'Payment ID is required'),
    signature: z.string().min(1, 'Signature is required'),
  }),
});
