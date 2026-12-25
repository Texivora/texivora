import { mutationOptions } from '@tanstack/react-query';
import { createClientOnlyFn } from '@tanstack/react-start';
import type { IconPackContent } from '@texivora/icons';
import type { SvgIcon } from '@texivora/icons/svg';
import { z } from 'zod';
import { type OnProgress, refreshAddedPack, storePack } from './store-pack';

/** How long files are read before the page gets a turn, in milliseconds. */
const turn = 50;
/** How many icons the pack's own page shows. */
const sampleCount = 8;
/** A longer license is one of something else than icons. */
const maximumLicense = 90_000;

/** The files someone chose, as the icons they can become. */
export type SvgPack = {
  /** The folder they were in, to name the pack after. */
  folder: string;
  icons: { name: string; icon: SvgIcon }[];
  leftOut: { path: string; reason: string }[];
  /** The text of a license file that was among them. */
  license: string | undefined;
};

/** What a person says about icons they bring. */
export const uploadedPack = z.object({
  name: z.string().trim().min(1, 'Name the pack.').max(80),
  author: z.string().trim().min(1, 'Say who made the icons.').max(200),
  license: z.string().trim().min(1, 'Say how you may use them.').max(100),
  website: z
    .url({ protocol: /^https$/, error: 'Enter an address with https://.' })
    .max(500),
  /** Whether icons with one color take the color of the text around them. */
  textColor: z.boolean(),
});

/** Large, so it is left out of what the server runs. */
const loadReader = createClientOnlyFn(() =>
  Promise.all([import('@texivora/icons'), import('@texivora/icons/svg')]),
);

/** Where a file was in the folder it came from. */
function filePath(file: File & { path?: string }) {
  return (file.webkitRelativePath || file.path || file.name).replace(
    /^\.?\//,
    '',
  );
}

function pageTurn() {
  return new Promise((resolve) => {
    setTimeout(resolve);
  });
}

/** Reads the SVG files among these, without holding up the page. */
async function readSvgFiles(
  files: readonly File[],
  onProgress: OnProgress,
): Promise<SvgPack> {
  const [{ iconNames, maximumWorkspaceIcons }, { readSvgIcon }] =
    await loadReader();
  const chosen = files
    .map((file) => ({ file, path: filePath(file) }))
    .filter(({ path }) => /\.svg$/i.test(path));

  if (chosen.length === 0) {
    throw new Error('There are no SVG files in what you chose.');
  }

  if (chosen.length > maximumWorkspaceIcons) {
    throw new Error(
      `A pack can have up to ${maximumWorkspaceIcons.toLocaleString()} icons. Choose a folder with fewer files.`,
    );
  }

  const names = iconNames(chosen.map(({ path }) => path));
  const icons: SvgPack['icons'] = [];
  const leftOut: SvgPack['leftOut'] = [];
  let turned = performance.now();

  for (const [index, { file, path }] of chosen.entries()) {
    const name = names[index];

    if (name) {
      try {
        icons.push({ name, icon: readSvgIcon(await file.text()) });
      } catch (cause) {
        leftOut.push({
          path,
          reason: cause instanceof Error ? cause.message : 'It can’t be read.',
        });
      }
    } else {
      leftOut.push({
        path,
        reason: 'Its name can’t be used, or another file has the same one.',
      });
    }

    if (performance.now() - turned > turn) {
      onProgress(Math.round((index / chosen.length) * 100));
      await pageTurn();
      turned = performance.now();
    }
  }

  if (icons.length === 0) {
    throw new Error(
      `None of these files can be an icon. ${leftOut[0]?.path}: ${leftOut[0]?.reason}`,
    );
  }

  const licenseFile = files.find(
    (file) =>
      /^licen[cs]e(?:\.(?:txt|md))?$/i.test(file.name) &&
      file.size <= maximumLicense,
  );
  const [folder = '', ...inside] = chosen[0]!.path.split('/');

  return {
    folder: inside.length > 0 ? folder : '',
    icons: icons.sort((first, second) => first.name.localeCompare(second.name)),
    leftOut,
    license: (await licenseFile?.text())?.trim() || undefined,
  };
}

export function readSvgFilesMutationOptions(onProgress: OnProgress) {
  return mutationOptions({
    mutationFn: (files: readonly File[]) => readSvgFiles(files, onProgress),
  });
}

/** What the icons draw, in their own colors or in that of the text. */
export function packDrawings(
  { icons }: SvgPack,
  textColor: boolean,
): IconPackContent['icons'] {
  return Object.fromEntries(
    icons.map(({ name, icon: { width, height, body, textBody } }) => [
      name,
      { width, height, body: textColor ? (textBody ?? body) : body },
    ]),
  );
}

/** Some of the icons, from the first to the last. */
function sampleNames({ icons }: SvgPack) {
  const step = Math.max(1, icons.length / sampleCount);

  return icons
    .filter((_, index) => Math.floor(index % step) === 0)
    .slice(0, sampleCount)
    .map(({ name }) => name);
}

/** Stores icons that someone brings in the project's workspace. */
export function uploadPackMutationOptions(
  projectId: string,
  pack: SvgPack,
  onProgress: OnProgress,
) {
  return mutationOptions({
    mutationFn: ({
      name,
      author,
      license,
      website,
      textColor,
    }: z.infer<typeof uploadedPack>) =>
      storePack(
        projectId,
        {
          name,
          version: '1.0.0',
          author: { name: author },
          license: { name: license, url: website },
        },
        {
          content: { icons: packDrawings(pack, textColor), aliases: {} },
          samples: sampleNames(pack),
          license: [
            `${name} by ${author}`,
            `License: ${license} (${website})`,
            ...(pack.license ? ['', pack.license] : []),
          ].join('\n'),
        },
        onProgress,
      ),
    onSuccess: refreshAddedPack(projectId),
  });
}
