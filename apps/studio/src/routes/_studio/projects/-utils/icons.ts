import {
  hashKey,
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
} from '@tanstack/react-query';
import { findFile, searchPacks } from '@texivora/icons-plugin';
import { listIcons, readIcons } from '../../../../server/functions';

/** An installed icon pack: its icons' names, and where they are kept. */
export type InstalledPack = Awaited<ReturnType<typeof listIcons>>[number];

export function iconsQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['icons', projectId],
    queryFn: () => listIcons({ data: { projectId } }),
  });
}

/** One file of a pack's drawings. A pack's version never changes. */
export function iconFileQueryOptions(
  projectId: string,
  { id, digest }: Pick<InstalledPack, 'id' | 'digest'>,
  file: number,
) {
  return queryOptions({
    queryKey: ['icon-file', projectId, id, digest, file],
    queryFn: () => readIcons({ data: { projectId, pack: id, digest, file } }),
    staleTime: ({ state }) => (state.data ? Number.POSITIVE_INFINITY : 0),
  });
}

/** How many icons are loaded at first, and each time the end is near. */
export const iconPageSize = 96;

/** The icons of some packs that match a search, a part at a time. */
export function foundIconsQueryOptions(
  projectId: string,
  packs: readonly InstalledPack[],
  search: string,
) {
  return infiniteQueryOptions({
    queryKey: [
      'found-icons',
      projectId,
      packs.map(({ id, digest }) => ({ id, digest })),
      search,
    ],
    queryFn: async ({ client, pageParam, queryKey }) => {
      const found = searchPacks(packs, search);
      const end = pageParam + iconPageSize;
      const results = await Promise.allSettled(
        found.slice(pageParam, end).map(async ({ pack, name }) => {
          // Icons of the same file share one request.
          const file = await client.fetchQuery(
            iconFileQueryOptions(projectId, pack, findFile(pack, name)!),
          );

          if (!file) {
            throw new Error('The icons of this pack are not there any more.');
          }

          return { pack: pack.id, packName: pack.name, name, icon: file[name] };
        }),
      );

      const failed = results.filter((result) => result.status === 'rejected');
      const icons = results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : [],
      );

      if (failed[0] && icons.length === 0) {
        throw failed[0].reason;
      }

      return {
        /** Which search found them. */
        list: hashKey(queryKey),
        icons,
        /** How many have a drawing that could not be loaded. */
        failed: failed.length,
        left: Math.max(found.length - end, 0),
        next: end < found.length ? end : undefined,
      };
    },
    initialPageParam: 0,
    getNextPageParam: ({ next }) => next,
    // A pack's version never changes.
    staleTime: Number.POSITIVE_INFINITY,
    // The icons stay while the next search is on its way.
    placeholderData: keepPreviousData,
  });
}
