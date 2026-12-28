import { mutationOptions, queryOptions } from '@tanstack/react-query';
import {
  acceptAppDraft,
  listAppDrafts,
  previewAppDraft,
} from '../../../../server/functions';
import { applicationQueryOptions } from '../../-utils/queries';
import { reloadCollections } from './collections';
import { componentsQueryOptions } from './components';
import { variablesQueryOptions } from './saved-variables';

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
    // Studio must know the app and what its pages use before it opens them.
    onSuccess: (_app, { data: { projectId } }, _result, { client }) =>
      Promise.all([
        client.invalidateQueries({
          queryKey: applicationQueryOptions().queryKey,
        }),
        client.invalidateQueries({
          queryKey: componentsQueryOptions(projectId).queryKey,
        }),
        client.invalidateQueries({
          queryKey: variablesQueryOptions(projectId).queryKey,
        }),
        reloadCollections(client, projectId),
      ]),
  });
}

/** What adding the chosen pages of a new app is called. */
export function addLabel(chosen: number, all: number) {
  return chosen === all ? 'Add to project' : `Add ${chosen} of ${all} pages`;
}
