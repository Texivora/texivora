import { type IconDrawing, iconDrawing } from '@texivora/kernel';
import { z } from 'zod';

/** How many icons are kept together, so a few can be read without the rest. */
export const iconsPerFile = 200;

/** One of the files a pack is kept in: some of its icons, by their names. */
export const packFile = z.record(z.string(), iconDrawing);

/** What a pack has in it. Its names are in the order of its files. */
export const packIndex = z.object({
  iconsPerFile: z.number().int().positive(),
  names: z.array(z.string()),
  aliases: z.record(z.string(), z.string()),
  /** The license text its icons have to come with wherever they are copied. */
  license: z.string(),
});

export type PackIndex = z.infer<typeof packIndex>;

/** How many files a pack of this many icons is kept in. */
export function countFiles(icons: number) {
  return Math.ceil(icons / iconsPerFile);
}

/** The files a pack is kept in, in order. */
export function splitIcons(icons: Readonly<Record<string, IconDrawing>>) {
  const entries = Object.entries(icons);

  return Array.from({ length: countFiles(entries.length) }, (_, file) =>
    Object.fromEntries(
      entries.slice(file * iconsPerFile, (file + 1) * iconsPerFile),
    ),
  );
}

/** Which of a pack's files an icon is in, or undefined if it has no such icon. */
export function findFile(
  pack: Pick<PackIndex, 'names' | 'iconsPerFile'>,
  name: string,
) {
  const at = pack.names.indexOf(name);

  return at < 0 ? undefined : Math.floor(at / pack.iconsPerFile);
}
