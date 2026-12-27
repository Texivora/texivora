import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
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
