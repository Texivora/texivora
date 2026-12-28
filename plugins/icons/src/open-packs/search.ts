import type { OpenPack } from './index';

/** The packs that match a search in their name, author or license. */
export function findOpenPacks(packs: readonly OpenPack[], search: string) {
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);

  return packs.filter(({ name, prefix, author, license }) => {
    const text =
      `${name} ${prefix} ${author.name} ${license.title}`.toLocaleLowerCase();

    return words.every((word) => text.includes(word));
  });
}
