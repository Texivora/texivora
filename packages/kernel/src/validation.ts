import { z } from 'zod';
import { startingPoint } from './parts';

export const workspaceInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a workspace name.')
    .max(100, 'Use 100 characters or fewer.'),
});
export const projectType = z.enum(['application', 'static-site', 'cms', 'api']);
export const projectInput = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter a project name.')
      .max(100, 'Use 100 characters or fewer.'),
    description: z.string().trim().max(1000, 'Use 1,000 characters or fewer.'),
    start: startingPoint,
  })
  .strict();
export const applicationInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a project name.')
    .max(100, 'Use 100 characters or fewer.'),
  description: z.string().trim().max(1000, 'Use 1,000 characters or fewer.'),
  externalUrl: z.union([
    z.literal(''),
    z
      .url('Enter a valid URL.')
      .refine(
        (value) => /^https?:\/\//.test(value),
        'Use an HTTP or HTTPS URL.',
      ),
  ]),
});
export const applicationIconSource = z.enum(['favicon', 'upload', 'monogram']);
// Null is the default color, which follows the theme.
export const monogramColor = z
  .string()
  .regex(/^#[0-9a-f]{6}$/)
  .nullable();
