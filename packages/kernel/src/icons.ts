import { z } from 'zod';

/** An icon's name in its pack. */
export const iconName = z
  .string()
  .max(100)
  .regex(/^[a-z\d]+(?:-[a-z\d]+)*$/);

/** An icon as pages store it: the plugin its pack comes with, and its name. */
export const iconRef = z.object({ pack: z.uuid(), name: iconName }).strict();

/**
 * What an icon draws. The body is SVG that was checked when its pack was
 * installed, so it can be written into a page as it is.
 */
export const iconDrawing = z
  .object({ body: z.string(), width: z.number(), height: z.number() })
  .strict();

/** The license a pack's icons have to come with wherever they are copied. */
export const packLicense = z
  .object({ pack: z.string(), text: z.string() })
  .strict();

export type IconRef = z.infer<typeof iconRef>;
export type IconDrawing = z.infer<typeof iconDrawing>;
export type PackLicense = z.infer<typeof packLicense>;

/** Names an icon of any pack, to look its drawing up by. */
export function iconKey({ pack, name }: IconRef) {
  return `${pack}/${name}`;
}
