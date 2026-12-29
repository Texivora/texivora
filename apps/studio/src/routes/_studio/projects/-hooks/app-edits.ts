import { type UseQueryResult, useQuery } from '@tanstack/react-query';
import {
  getRouteApi,
  useNavigate,
  useRouteContext,
} from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { draftsIn } from '../../-utils/agent-drafts';
import { notificationsQueryOptions } from '../../-utils/notifications';
import { appDraftsQueryOptions } from '../-utils/app-drafts';
import {
  type AppEdits,
  appEditsQueryOptions,
  editsOf,
} from '../-utils/app-edits';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

/** What the list of drafts says about the one the address names. */
export function useListedDraft() {
  const { projectId, draftId } = draftRoute.useParams();

  return useQuery({
    ...appDraftsQueryOptions(projectId),
    select: (drafts) => drafts.find(({ id }) => id === draftId) ?? null,
  });
}

/**
 * Reads a draft that shows again whenever its agent changed it, which the
 * notifications hear of. Changes made while it is being read come right after,
 * so an agent that works fast does not keep it from showing anything.
 */
export function useDraftUpdates(
  draftId: string,
  {
    data,
    isError,
    isFetching,
    refetch,
  }: Pick<
    UseQueryResult<{ updatedAt: number }>,
    'data' | 'isError' | 'isFetching' | 'refetch'
  >,
) {
  const { user } = useRouteContext({ from: '/_studio' });
  const { data: changedAt = 0 } = useQuery({
    ...notificationsQueryOptions(user.id),
    select: (notifications) =>
      draftsIn(notifications).find(({ id }) => id === draftId)?.updatedAt,
  });
  const isOld = data !== undefined && data.updatedAt < changedAt;

  useEffect(() => {
    if (isOld && !isFetching && !isError) {
      void refetch();
    }
  }, [isOld, isFetching, isError, refetch]);
}

/**
 * Leaves out what an agent decides to delete while the person looks at its
 * changes. They may have chosen another change to the same thing.
 */
export function useNewDeletions(
  draftId: string,
  review: AppEdits | undefined,
  leaveOut: (ids: string[]) => void,
) {
  const seen = useRef<{ draftId: string; ids: string[] }>(undefined);

  useEffect(() => {
    if (!review) {
      return;
    }

    const ids = review.removed.map(({ id }) => id);
    const known = seen.current?.draftId === draftId ? seen.current.ids : ids;
    const added = ids.filter((id) => !known.includes(id));

    seen.current = { draftId, ids };

    if (added.length > 0) {
      leaveOut(added);
    }
  }, [draftId, review, leaveOut]);
}

/** What the person leaves out of a draft, which its address keeps. */
export function useLeftOut() {
  const { without = [] } = draftRoute.useSearch();
  const navigate = useNavigate();

  return {
    without,
    leaveOut: (ids: string[]) =>
      void navigate({
        to: '.',
        replace: true,
        search: ({ without: previous = [], ...search }) => ({
          ...search,
          without: [...new Set([...previous, ...ids])],
        }),
      }),
    choose: (id: string, isChosen: boolean) =>
      void navigate({
        to: '.',
        replace: true,
        search: ({ without: previous = [], ...search }) => ({
          ...search,
          without: isChosen
            ? previous.filter((item) => item !== id)
            : [...previous, id],
        }),
      }),
  };
}

/** The changes to an app under review, and which of them are chosen. */
export function useAppEdits() {
  const { projectId, draftId } = draftRoute.useParams();
  const { without } = useLeftOut();
  const review = useQuery(appEditsQueryOptions(projectId, draftId));
  const edits = review.data ? editsOf(review.data) : [];

  return {
    review,
    chosen: edits.map(({ id }) => id).filter((id) => !without.includes(id)),
  };
}
