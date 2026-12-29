import type { IconDrawing } from '@texivora/kernel';
import type { z } from 'zod';
import type { iconPackContents } from './define';
import { splitIcons } from './files';

/** How many files of a pack are on their way at the same time. */
const parallel = 4;
const maximumTries = 3;

type Icons = Record<string, IconDrawing>;

/** Is told how far the work is, in percent. */
export type OnProgress = (percent: number) => void;

/** How someone follows the work, and stops it. */
export type Following = {
  onProgress?: OnProgress | undefined;
  signal?: AbortSignal | undefined;
};

/** Where the icons of a pack are kept, whatever takes them there. */
export type PackStore = {
  storeFile: (file: number, icons: Icons) => Promise<unknown>;
  /** Makes the pack ready, once all of its files are there. */
  finish: (contents: z.input<typeof iconPackContents>) => Promise<unknown>;
};

async function retried<Result>(
  work: () => Promise<Result>,
  signal?: AbortSignal,
) {
  for (let attempt = 1; ; attempt += 1) {
    signal?.throwIfAborted();

    try {
      return await work();
    } catch (cause) {
      if (attempt === maximumTries) {
        throw cause;
      }
    }
  }
}

/**
 * Runs the work for each of these numbers, a few at a time. When it fails or
 * is stopped, what is on its way is waited for, so nothing comes after it.
 */
async function forEachFile(
  count: number,
  work: (file: number) => Promise<unknown>,
  signal?: AbortSignal,
) {
  const files = Array.from({ length: count }, (_, file) => file).values();

  async function next() {
    for (const file of files) {
      await retried(() => work(file), signal);
    }
  }

  const results = await Promise.allSettled(
    Array.from({ length: parallel }, next),
  );
  const failed = results.find(({ status }) => status === 'rejected');

  if (failed?.status === 'rejected') {
    throw failed.reason;
  }
}

/**
 * Sends the icons of a pack to where they are kept, in parts, because one
 * request could not check a large pack.
 */
export async function sendIcons(
  store: PackStore,
  {
    icons,
    aliases = {},
    license = '',
  }: { icons: Icons; aliases?: Record<string, string>; license?: string },
  { onProgress, signal }: Following = {},
) {
  const files = splitIcons(Object.entries(icons));
  let stored = 0;

  await forEachFile(
    files.length,
    async (file) => {
      await store.storeFile(file, files[file]!);
      stored += 1;
      onProgress?.(Math.round((stored / files.length) * 100));
    },
    signal,
  );
  signal?.throwIfAborted();
  await store.finish({ names: Object.keys(icons), aliases, license });
}

/** Reads all icons of a pack from the files it is kept in. */
export async function receiveIcons<
  File extends { files: number; icons: Icons },
>(readFile: (file: number) => Promise<File>) {
  const first = await retried(() => readFile(0));
  const rest: Icons[] = [];

  await forEachFile(first.files - 1, async (index) => {
    rest[index] = (await readFile(index + 1)).icons;
  });

  return { ...first, icons: Object.assign({}, first.icons, ...rest) as Icons };
}
