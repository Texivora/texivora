import { queryOptions } from '@tanstack/react-query';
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
