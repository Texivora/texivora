import { iconName } from '@texivora/kernel';

/** Words in lower case with dashes, such as `arrow-left` for `ArrowLeft`. */
function dashed(text: string) {
  return text
    .normalize('NFKD')
    .replaceAll(/\p{Mark}/gu, '')
    .replaceAll(/([a-z\d])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replaceAll(/[^a-z\d]+/g, '-')
    .replaceAll(/^-|-$/g, '');
}

/** The folders that tell a file apart from others with the same name. */
function ownFolders(folders: string[], others: readonly string[][]) {
  return folders.filter((folder, depth) =>
    others.some((other) => other[depth] !== folder),
  );
}

/**
 * Names icons after their files. Where files in several folders have the same
 * name, such as `solid/home.svg` and `outline/home.svg`, the folder is added.
 * A file that can't have a name of its own gets none.
 */
export function iconNames(paths: readonly string[]): (string | undefined)[] {
  const files = paths.map((path) => {
    const folders = path.split('/').filter((part) => part && part !== '.');
    const file = folders.pop() ?? '';

    return { name: dashed(file.replace(/\.svg$/i, '')), folders };
  });
  const sameName = Map.groupBy(files, ({ name }) => name);
  const taken = new Set<string>();

  return files.map(({ name, folders }) => {
    const others = sameName.get(name)!.map((file) => file.folders);
    const chosen =
      name && dashed([name, ...ownFolders(folders, others)].join('-'));

    if (taken.has(chosen) || !iconName.safeParse(chosen).success) {
      return undefined;
    }

    taken.add(chosen);

    return chosen;
  });
}
