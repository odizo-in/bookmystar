import { z } from 'zod';

export const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().min(2).optional(),
    avatar: z.string().optional(),
    bio: z.string().max(1000).optional(),
    category: z.string().optional(),
    dob: z.string().optional(),
    age: z.number().int().min(18).optional(),
    social: z.record(z.string()).optional(),
  }),
});

export const updatePricingSchema = z.object({
  body: z.object({
    video10: z.number().min(0).optional(),
    video15: z.number().min(0).optional(),
    video30: z.number().min(0).optional(),
    video60: z.number().min(0).optional(),
    voice10: z.number().min(0).optional(),
    voice15: z.number().min(0).optional(),
    voice30: z.number().min(0).optional(),
    voice60: z.number().min(0).optional(),
    videoEnabled: z.boolean().optional(),
    voiceEnabled: z.boolean().optional(),
  }),
});

export const updateAvailabilitySchema = z.object({
  body: z.object({
    slots: z.array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        startTime: z.string().regex(/^\d{2}:\d{2}$/),
        endTime: z.string().regex(/^\d{2}:\d{2}$/),
        isActive: z.boolean().default(true),
      })
    ),
  }),
});

export const submitKycSchema = z.object({
  body: z.object({
    idDocType: z.enum(['AADHAAR', 'PAN', 'PASSPORT']),
    idDocUrl: z.string().url('Valid document URL is required'),
    idDocName: z.string().min(1),
  }),
});
