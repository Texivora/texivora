import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import {
  brokenCopy,
  brokenDesign,
  brokenLock,
  type Component,
  LockedError,
  type PageDocument,
  type PageNode,
  type PropertyGroup,
} from '@texivora/kernel';
import { liftLock, setLock } from '../../../../server/functions';
import { notify } from '../../-utils/notify';
import { type Lock, lockedGroups, locksQueryOptions } from '../-utils/locks';
import { useProjectPermission } from './project-access';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const noLocks: Lock[] = [];

/** The locks in a page or a component, and whether they hold for you. */
export function useLocks(resourceId: string) {
  const { projectId } = projectRoute.useParams();
  const { data = noLocks } = useQuery(locksQueryOptions(projectId));
  const canEdit = useProjectPermission('locks.edit');
  const locks = data.filter((lock) => lock.resourceId === resourceId);

  function refuse(node: PageNode | undefined) {
    if (node) {
      const { message } = new LockedError({ name: node.name ?? node.type });
      notify.error('Locked', message, 'locked');
    }

    return !node;
  }

  return {
    locks,
    /** Whether you set and lift them. They hold for everyone who does not. */
    canEdit,
    /** Whether you can't change `group` of an element. */
    isLocked: (
      document: PageDocument,
      elementId: string,
      group: PropertyGroup,
    ) => !canEdit && lockedGroups(document, locks, elementId).has(group),
    /** Whether a change keeps what is locked. If not, it says so. */
    keeps: (before: PageDocument, after: PageDocument) =>
      canEdit || refuse(brokenLock(before, after, locks)),
    /** The same for a change to a component of which `document` has copies. */
    keepsCopies: (
      document: PageDocument,
      components: readonly Component[],
      changed: Component,
    ) => {
      const before = components.find(({ id }) => id === changed.id);

      return (
        canEdit ||
        !before ||
        refuse(
          brokenDesign(
            before,
            changed,
            data.filter((lock) => lock.resourceId === changed.id),
          ) ??
            brokenCopy(
              document,
              locks,
              components,
              components.map((item) =>
                item.id === changed.id ? changed : item,
              ),
            ),
        )
      );
    },
  };
}

/** Locks an element for everyone else. Without groups, it lifts the lock. */
export function useSetLock() {
  const { projectId } = projectRoute.useParams();
  const queryClient = useQueryClient();
  const { queryKey } = locksQueryOptions(projectId);

  return useMutation({
    mutationFn: ({ groups, ...element }: Lock) =>
      groups.length > 0
        ? setLock({ data: { projectId, ...element, groups } })
        : liftLock({ data: { projectId, ...element } }),
    // One at a time, so that the last choice is the one that stays.
    scope: { id: `locks/${projectId}` },
    onMutate: async (lock) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, (locks = noLocks) => [
        ...locks.filter(
          ({ resourceId, elementId }) =>
            resourceId !== lock.resourceId || elementId !== lock.elementId,
        ),
        ...(lock.groups.length > 0 ? [lock] : []),
      ]);
    },
    onError: (cause) => notify.error('Lock not saved', cause.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}
