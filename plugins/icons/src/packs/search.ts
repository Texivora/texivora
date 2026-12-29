import type { PackIndex } from './files';

/** An icon's name as people read it. */
export function iconTitle(name: string) {
  return name.replaceAll('-', ' ');
}

function searchWords(search: string) {
  return search
    .toLowerCase()
    .split(/[\s-]+/)
    .filter(Boolean);
}

/**
 * The icons of a pack whose name, or another name they go by, has every word
 * searched for. Those that start with the search come first.
 */
export function findIcons(
  { names, aliases }: Pick<PackIndex, 'names' | 'aliases'>,
  search: string,
) {
  const words = searchWords(search);

  if (words.length === 0) {
    return names;
  }

  function matches(name: string) {
    return words.every((word) => name.includes(word));
  }

  const others = new Set(
    Object.entries(aliases)
      .filter(([alias]) => matches(alias))
      .map(([, name]) => name),
  );
  const start = words.join('-');
  const found = names.filter((name) => matches(name) || others.has(name));

  return [
    ...found.filter((name) => name.startsWith(start)),
    ...found.filter((name) => !name.startsWith(start)),
  ];
}

/**
 * The icons of several packs that match a search, as one list. The closest
 * names come first, whichever pack they are from.
 */
export function searchPacks<Pack extends Pick<PackIndex, 'names' | 'aliases'>>(
  packs: readonly Pack[],
  search: string,
) {
  const start = searchWords(search).join('-');
  const found = packs.flatMap((pack) =>
    findIcons(pack, search).map((name) => ({ pack, name })),
  );

  if (!start) {
    return found;
  }

  return [
    ...found.filter(({ name }) => name === start),
    ...found.filter(({ name }) => name !== start && name.startsWith(start)),
    ...found.filter(({ name }) => !name.startsWith(start)),
  ];
}
