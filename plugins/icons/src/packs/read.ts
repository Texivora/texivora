import { type IconDrawing, iconName } from '@texivora/kernel';
import { z } from 'zod';
import { drawingMarkup } from './markup';

const size = z.number().positive().max(10_000);
/** The largest drawing one icon may have, in characters. */
const maximumBody = 100_000;
const maximumIcons = 20_000;
/** The most icons a pack that a workspace adds itself can have. */
export const maximumWorkspaceIcons = 40_000;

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

export type IconPackContent = {
  icons: Record<string, IconDrawing>;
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

type WrittenIcon = z.infer<typeof iconSet>['icons'][string];

function readSet(input: unknown) {
  const parsed = iconSet.safeParse(input);

  if (!parsed.success) {
    throw new IconPackError('This is not a set of icons.');
  }

  return parsed.data;
}

function refuseCount(count: number, limit: number) {
  if (count === 0 || count > limit) {
    throw new IconPackError(
      `A pack has between 1 and ${limit.toLocaleString('en')} icons.`,
    );
  }
}

/** What an icon draws, or why it can't be used. */
function readIcon(
  name: string,
  icon: WrittenIcon,
  set: { width: number; height: number },
): IconDrawing | IconPackError {
  if (!iconName.safeParse(name).success) {
    return new IconPackError('An icon has a name that can’t be used.', name);
  }

  const body = drawingMarkup(icon.body);

  if (!body || icon.left || icon.top) {
    return new IconPackError(`“${name}” has more than a drawing in it.`, name);
  }

  return {
    body,
    width: icon.width ?? set.width,
    height: icon.height ?? set.height,
  };
}

/** Only plain other names; a turned or mirrored icon is left out. */
function readAliases(
  aliases: z.infer<typeof iconSet>['aliases'],
  icons: ReadonlyMap<string, IconDrawing>,
) {
  return Object.fromEntries(
    Object.entries(aliases ?? {}).flatMap(([name, alias]) =>
      Object.keys(alias).length === 1 &&
      icons.has(alias.parent) &&
      !icons.has(name) &&
      iconName.safeParse(name).success
        ? [[name, alias.parent] as const]
        : [],
    ),
  );
}

/**
 * Reads an Iconify JSON set. One icon that could do more than draw refuses the
 * whole set. Icons the set has retired are left out.
 */
export function readIconPack(input: unknown): IconPackContent {
  const { pack, refused } = readUsableIcons(input, maximumIcons);

  if (refused[0]) {
    throw refused[0];
  }

  return pack;
}

/**
 * Reads the icons of an Iconify JSON set that only draw, and says which others
 * it has. Packs that many people work on often have a few that do more.
 */
export function readUsableIcons(
  input: unknown,
  limit = maximumWorkspaceIcons,
): { pack: IconPackContent; refused: IconPackError[] } {
  const set = readSet(input);
  const entries = Object.entries(set.icons).filter(([, icon]) => !icon.hidden);

  refuseCount(entries.length, limit);
  const icons = new Map<string, IconDrawing>();
  const refused: IconPackError[] = [];

  for (const [name, written] of entries) {
    const icon = readIcon(name, written, set);

    if (icon instanceof IconPackError) {
      refused.push(icon);
    } else {
      icons.set(name, icon);
    }
  }

  return {
    pack: {
      icons: Object.fromEntries(icons),
      aliases: readAliases(set.aliases, icons),
    },
    refused,
  };
}
