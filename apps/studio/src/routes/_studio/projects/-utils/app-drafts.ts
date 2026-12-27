import { mutationOptions, queryOptions } from '@tanstack/react-query';
import {
  acceptAppDraft,
  discardAppDraft,
  listAppDrafts,
  previewAppDraft,
} from '../../../../server/functions';
import { applicationQueryOptions } from '../../-utils/queries';

/**
 * The apps an agent built for this person that they have not decided on. It is
 * read again when they come back to Studio, where the agent sent them.
 */
export function appDraftsQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['app-drafts', projectId],
    queryFn: () => listAppDrafts({ data: { projectId } }),
    staleTime: 0,
  });
}

/** A draft's site, with the version of it that this shows. */
export function appDraftQueryOptions(projectId: string, draftId: string) {
  return queryOptions({
    queryKey: ['app-drafts', projectId, draftId],
    queryFn: () => previewAppDraft({ data: { projectId, draftId } }),
    staleTime: 0,
    retry: false,
  });
}

/** Its key lets the preview say why a draft was not added. */
export function acceptAppDraftMutationOptions(draftId: string) {
  return mutationOptions({
    mutationKey: ['accept-app-draft', draftId],
    mutationFn: acceptAppDraft,
    // The project list must have the app before Studio opens it.
    onSuccess: (_app, _variables, _result, { client }) =>
      client.invalidateQueries({
        queryKey: applicationQueryOptions().queryKey,
      }),
  });
}

export function discardAppDraftMutationOptions() {
  return mutationOptions({ mutationFn: discardAppDraft });
}
