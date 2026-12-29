import { type UseQueryResult, useQuery } from '@tanstack/react-query';
import { getRouteApi, useRouteContext } from '@tanstack/react-router';
import { useEffect } from 'react';
import { notificationsQueryOptions } from '../../-utils/notifications';
import { appDraftsQueryOptions } from '../-utils/app-drafts';
import { appEditsQueryOptions, editsOf } from '../-utils/app-edits';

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
      notifications.find(({ kind, id }) => kind === 'draft' && id === draftId)
        ?.updatedAt,
  });
  const isOld = data !== undefined && data.updatedAt < changedAt;

  useEffect(() => {
    if (isOld && !isFetching && !isError) {
      void refetch();
    }
  }, [isOld, isFetching, isError, refetch]);
}

/** The changes to an app under review, and which of them are chosen. */
export function useAppEdits() {
  const { projectId, draftId } = draftRoute.useParams();
  const { without = [] } = draftRoute.useSearch();
  const review = useQuery(appEditsQueryOptions(projectId, draftId));
  const edits = review.data ? editsOf(review.data) : [];

  return {
    review,
    chosen: edits.map(({ id }) => id).filter((id) => !without.includes(id)),
  };
}
