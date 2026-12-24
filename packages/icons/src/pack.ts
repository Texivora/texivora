import { z } from 'zod';
import { drawingMarkup } from './markup';

/** An icon's name in its pack. */
export const iconName = z
  .string()
  .max(100)
  .regex(/^[a-z\d]+(?:-[a-z\d]+)*$/);

const size = z.number().positive().max(10_000);
/** The largest drawing one icon may have, in characters. */
const maximumBody = 100_000;
const maximumIcons = 20_000;

// Only what an icon needs is read. Sets carry more, such as when they changed.
const iconSet = z.object({
  icons: z.record(
    z.string(),
    z.object({
      body: z.string().max(maximumBody),
      width: size.optional(),
      height: size.optional(),
      left: z.number().optional(),
      top: z.number().optional(),
      hidden: z.boolean().optional(),
    }),
  ),
  aliases: z
    .record(z.string(), z.looseObject({ parent: z.string() }))
    .optional(),
  width: size.default(16),
  height: size.default(16),
});

export type Icon = {
  /** What it draws, in SVG elements that can't do anything else. */
  body: string;
  width: number;
  height: number;
};

export type IconPackContent = {
  icons: Record<string, Icon>;
  /** Other names an icon is known by, to find it with. */
  aliases: Record<string, string>;
};

/** Why a pack can't be used, naming the icon that is at fault, if one is. */
export class IconPackError extends Error {
  readonly icon: string | undefined;

  constructor(message: string, icon?: string) {
    super(message);
    this.name = 'IconPackError';
    this.icon = icon;
  }
}

/**
 * Reads an Iconify JSON set. One icon that could do more than draw refuses the
 * whole set. Icons the set has retired are left out.
 */
export function readIconPack(input: unknown): IconPackContent {
  const parsed = iconSet.safeParse(input);

  if (!parsed.success) {
    throw new IconPackError('This is not a set of icons.');
  }

  const set = parsed.data;
  const entries = Object.entries(set.icons).filter(([, icon]) => !icon.hidden);

  if (entries.length === 0 || entries.length > maximumIcons) {
    throw new IconPackError(
      `A pack has between 1 and ${maximumIcons.toLocaleString('en')} icons.`,
    );
  }

  const icons = new Map(
    entries.map(([name, icon]) => {
      const body = drawingMarkup(icon.body);

      if (!iconName.safeParse(name).success) {
        throw new IconPackError('An icon has a name that can’t be used.', name);
      }

      if (!body || icon.left || icon.top) {
        throw new IconPackError(
          `“${name}” has more than a drawing in it.`,
          name,
        );
      }

      return [
        name,
        {
          body,
          width: icon.width ?? set.width,
          height: icon.height ?? set.height,
        },
      ] as const;
    }),
  );
  // Only plain other names; a turned or mirrored icon is left out.
  const aliases = Object.entries(set.aliases ?? {}).flatMap(([name, alias]) =>
    Object.keys(alias).length === 1 &&
    icons.has(alias.parent) &&
    !icons.has(name) &&
    iconName.safeParse(name).success
      ? [[name, alias.parent] as const]
      : [],
  );

  return {
    icons: Object.fromEntries(icons),
    aliases: Object.fromEntries(aliases),
  };
}
