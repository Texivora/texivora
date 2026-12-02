import { z } from 'zod';

export const workspaceInput = z.object({
  name: z.string().trim().min(1).max(100),
});
export const applicationInput = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(1000),
  externalUrl: z.union([
    z.literal(''),
    z
      .url()
      .refine(
        (value) => /^https?:\/\//.test(value),
        'Use an HTTP or HTTPS URL.',
      ),
  ]),
});
export const applicationIconSource = z.enum(['favicon', 'upload', 'monogram']);
