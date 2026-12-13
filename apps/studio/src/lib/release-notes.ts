import { z } from 'zod';
import bundledNotes from '../../release-notes.json';

/** A released version, such as `0.12.1`. */
export const releaseVersion = z.string().regex(/^\d+\.\d+\.\d+$/);
/** What changed for people using Studio in one version. */
export const releaseNote = z.object({
  version: releaseVersion,
  changes: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
});
export const releaseNotes = z.array(releaseNote);

export type ReleaseNote = z.infer<typeof releaseNote>;

/** How many versions the update card lists before summing up the rest. */
export const listedVersions = 5;

const parsed = releaseNotes.safeParse(bundledNotes);
// Notes that fail validation are left out rather than breaking the endpoint.
const notes = parsed.success ? parsed.data : [];

/** Orders `major.minor.patch` versions, oldest first. */
export function compareVersions(left: string, right: string) {
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);

  for (let index = 0; index < 3; index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);

    if (difference !== 0) {
      return difference;
    }
  }

  return 0;
}

/**
 * The notes of every version newer than `since`, newest first, with how many
 * more there are beyond those listed.
 */
export function notesSince(
  since: string | undefined,
  all: ReleaseNote[] = notes,
) {
  const newer = all
    .filter((note) => !since || compareVersions(note.version, since) > 0)
    .sort((left, right) => compareVersions(right.version, left.version));

  return {
    notes: newer.slice(0, listedVersions),
    earlier: Math.max(0, newer.length - listedVersions),
  };
}
