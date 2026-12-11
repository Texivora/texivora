import { z } from 'zod';

const color = z.string().regex(/^(?:#[0-9a-fA-F]{3,8}|transparent)$/);
export const pageAppearance = z
  .object({
    fill: color.optional(),
    color: color.optional(),
    borderColor: color.optional(),
    borderWidth: z.number().min(0).max(100).optional(),
    radius: z.number().min(0).max(10000).optional(),
    opacity: z.number().min(0).max(1).optional(),
    fontFamily: z
      .enum([
        'sans-serif',
        'serif',
        'monospace',
        'Arial',
        'Georgia',
        'Verdana',
        'Trebuchet MS',
      ])
      .optional(),
    fontSize: z.number().min(1).max(1000).optional(),
    fontWeight: z
      .enum(['300', '400', '500', '600', '700', '800', '900'])
      .optional(),
    lineHeight: z.number().min(0.5).max(5).optional(),
    textAlign: z.enum(['left', 'center', 'right', 'justify']).optional(),
    /** Where text sits in its box when the box is taller than the text. */
    verticalAlign: z.enum(['top', 'middle', 'bottom']).optional(),
  })
  .strict();
