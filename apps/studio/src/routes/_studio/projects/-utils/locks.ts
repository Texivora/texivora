import { queryOptions } from '@tanstack/react-query';
import type { PageDocument, PropertyGroup } from '@texivora/kernel';
import { listLocks } from '../../../../server/functions';

export type Lock = Awaited<ReturnType<typeof listLocks>>[number];

/** How Studio names what a lock keeps, in the order it lists them. */
export const lockedNames: Record<PropertyGroup, string> = {
  text: 'Text',
  colors: 'Colors',
  size: 'Size',
  position: 'Position',
  links: 'Links',
  rest: 'Everything else',
};

const listed = new Intl.ListFormat('en');

/** What a lock keeps in words, such as `its text and colors`. */
export function describeLock(groups: readonly PropertyGroup[]) {
  if (groups.length === Object.keys(lockedNames).length) {
    return 'everything here';
  }

  return `its ${listed.format(
    groups.map((group) =>
      group === 'rest' ? 'other properties' : lockedNames[group].toLowerCase(),
    ),
  )}`;
}

export function locksQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['locks', projectId],
    queryFn: () => listLocks({ data: { projectId } }),
    staleTime: 30_000,
  });
}

/** What the locks of an element, and of all that it is in, keep of it. */
export function lockedGroups(
  { nodes }: PageDocument,
  locks: readonly Lock[],
  elementId: string,
) {
  const groups = new Set<PropertyGroup>();
  let node = nodes.find(({ id }) => id === elementId);

  while (node) {
    const { id, parentId } = node;

    for (const lock of locks) {
      if (lock.elementId === id) {
        lock.groups.forEach((group) => groups.add(group));
      }
    }

    node = nodes.find((item) => item.id === parentId);
  }

  return groups;
}
