import { maximumWorkspaceIcons } from '../packs/read';
import type { OnProgress } from '../packs/transfer';
import { readSvgIcon } from './icon';
import { iconNames } from './names';
import type { SvgPack } from './pack';

/** How long files are read before the page gets a turn, in milliseconds. */
const turn = 50;
/** A longer license is one of something else than icons. */
const maximumLicense = 90_000;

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
export async function readSvgFiles(
  files: readonly File[],
  onProgress: OnProgress,
): Promise<SvgPack> {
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
