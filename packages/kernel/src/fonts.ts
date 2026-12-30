import { z } from 'zod';

/** What browsers have a font of their own for. */
const genericFamilies = ['sans-serif', 'serif', 'monospace'] as const;

/**
 * The font of some text: a kind of font, or the name of one, and then what
 * draws the text without it, such as `Lora, serif`. Which fonts there are is up
 * to plugins, so text keeps the name of one that is gone.
 */
export const pageFontFamily = z
  .string()
  .max(100)
  .regex(
    /^[\p{L}\p{N}][\p{L}\p{N} _.+-]*(?:, (?:sans-serif|serif|monospace))?$/u,
    'Use the name of a font, such as Lora, serif.',
  );

/** The name of a font, without what draws the text in its place. */
export function fontName(family: string) {
  return family.split(', ')[0] ?? family;
}

/** Whether every character of a font is as wide, as for code. */
export function isMonospace(family: string) {
  return family.split(', ').at(-1) === 'monospace';
}

/** A font as CSS names it. */
export function fontStack(family: string) {
  const [name, ...others] = family.split(', ');

  return genericFamilies.some((generic) => generic === name)
    ? family
    : [`"${name}"`, ...others].join(', ');
}

/** One file of a font, for some of its characters in some of its weights. */
export const fontFace = z.strictObject({
  /** The plugin that keeps the file, and what it calls it. */
  plugin: z.string().regex(/^[a-z\d-]{1,60}$/),
  file: z.string().regex(/^[a-f\d]{64}$/),
  style: z.enum(['normal', 'italic']),
  /** One weight, or the lightest and the heaviest, such as `100 900`. */
  weight: z.string().regex(/^\d{1,4}(?: \d{1,4})?$/),
  /** The characters in it, as CSS writes them. Without it, it has all. */
  characters: z
    .string()
    .max(5000)
    .regex(/^U\+[\dA-F?]+(?:-[\dA-F]+)?(?:, ?U\+[\dA-F?]+(?:-[\dA-F]+)?)*$/i)
    .optional(),
});

/** A font with the files that draw it. One of the device has none. */
export const fontFiles = z.strictObject({
  family: pageFontFamily,
  faces: z.array(fontFace),
});

export type FontFace = z.infer<typeof fontFace>;
export type FontFiles = z.infer<typeof fontFiles>;

/** Every font that these name, in text styles, elements and other sizes. */
export function usedFonts(value: unknown): string[] {
  const found = new Set<string>();

  function look(item: unknown) {
    if (typeof item !== 'object' || item === null) {
      return;
    }

    for (const [key, inside] of Object.entries(item)) {
      if (key === 'fontFamily' && typeof inside === 'string') {
        found.add(inside);
      } else {
        look(inside);
      }
    }
  }

  look(value);

  return [...found];
}
