import { z } from 'zod';
import { tokenRef } from './tokens';

export const pageColor = z
  .string()
  .regex(/^(?:#[0-9a-fA-F]{3,8}|transparent)$/);

export const pageFontFamily = z.enum([
  'sans-serif',
  'serif',
  'monospace',
  'Arial',
  'Georgia',
  'Verdana',
  'Trebuchet MS',
]);

export const pageFontWeight = z.enum([
  '300',
  '400',
  '500',
  '600',
  '700',
  '800',
  '900',
]);

export const pageRadius = z.number().min(0).max(10000);

export const pageLetterSpacing = z.number().min(-100).max(100);

/** Appearance as versions 1 to 4 store it: raw values only. */
export const positionedPageAppearance = z
  .object({
    fill: pageColor.optional(),
    color: pageColor.optional(),
    borderColor: pageColor.optional(),
    borderWidth: z.number().min(0).max(100).optional(),
    radius: pageRadius.optional(),
    opacity: z.number().min(0).max(1).optional(),
    fontFamily: pageFontFamily.optional(),
    fontSize: z.number().min(1).max(1000).optional(),
    fontWeight: pageFontWeight.optional(),
    lineHeight: z.number().min(0.5).max(5).optional(),
    textAlign: z.enum(['left', 'center', 'right', 'justify']).optional(),
    /** Where text sits in its box when the box is taller than the text. */
    verticalAlign: z.enum(['top', 'middle', 'bottom']).optional(),
  })
  .strict();

const themeColor = z.union([pageColor, tokenRef]);
/** A text color, or the color of the element around it. */
const textColor = z.union([themeColor, z.literal('inherit')]);

/**
 * What an element changes while the pointer or the keyboard is on it. Only
 * looks that leave everything where it is, so a page never moves under the
 * pointer.
 */
export const pageHover = z
  .object({
    fill: themeColor.optional(),
    color: textColor.optional(),
    borderColor: themeColor.optional(),
    borderWidth: z.number().min(0).max(100).optional(),
    opacity: z.number().min(0).max(1).optional(),
  })
  .strict();

/**
 * Appearance from version 5: colors and the radius can refer to theme
 * tokens, and text can use a theme text style. A text style replaces the
 * element's own font fields while it is set.
 */
export const pageAppearance = positionedPageAppearance
  .extend({
    fill: themeColor.optional(),
    color: textColor.optional(),
    borderColor: themeColor.optional(),
    radius: z.union([pageRadius, tokenRef]).optional(),
    letterSpacing: pageLetterSpacing.optional(),
    textStyle: tokenRef.optional(),
    /** What changes on hover, replaced as a whole by a size class or state. */
    hover: pageHover.optional(),
  })
  .strict();

export type PageHover = z.infer<typeof pageHover>;
export type PageAppearance = z.infer<typeof pageAppearance>;
