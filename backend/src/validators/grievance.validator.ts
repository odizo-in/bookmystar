import { z } from 'zod';

export const createGrievanceSchema = z.object({
  body: z.object({
    bookingId: z.string().min(1).optional(),
    category: z.enum(['TECHNICAL', 'PAYMENT', 'BEHAVIOR', 'NO_SHOW', 'QUALITY']),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
    subject: z.string().min(5, 'Subject must be at least 5 characters'),
    description: z.string().min(10, 'Description must be at least 10 characters'),
  }),
});

export const replyGrievanceSchema = z.object({
  body: z.object({
    message: z.string().min(1, 'Message cannot be empty'),
  }),
});

export const updateGrievanceStatusSchema = z.object({
  body: z.object({
    status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED']),
    internalNotes: z.string().optional(),
  }),
});
