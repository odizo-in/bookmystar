import { z } from 'zod';

export const requestPayoutSchema = z.object({
  body: z.object({
    amount: z.number().positive('Payout amount must be greater than zero'),
    method: z.enum(['UPI', 'NEFT', 'IMPS']).default('UPI'),
    destination: z.string().min(3, 'Destination account or UPI ID is required'),
  }),
});

export const updatePayoutStatusSchema = z.object({
  body: z.object({
    status: z.enum(['APPROVED', 'REJECTED', 'PROCESSED']),
    utrRef: z.string().optional(),
    rejectionReason: z.string().optional(),
  }),
});
