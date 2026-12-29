import {
  mutationOptions,
  type QueryClient,
  queryOptions,
} from '@tanstack/react-query';
import {
  acceptAppDraft,
  listAppDrafts,
  previewAppDraft,
} from '../../../../server/functions';
import { applicationQueryOptions } from '../../-utils/queries';
import { reloadCollections } from './collections';
import { componentsQueryOptions } from './components';
import { redirectsKey } from './redirects';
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

/** Reads an app again after a draft of it was saved, and what it can use. */
export function refreshApp(
  client: QueryClient,
  projectId: string,
  appId: string,
) {
  const pages = ['page', projectId, appId];
  client.removeQueries({ queryKey: pages, type: 'inactive' });

  return Promise.all([
    // An editor keeps the page it has, and loads the new one the next time.
    client.invalidateQueries({ queryKey: pages, refetchType: 'none' }),
    client.invalidateQueries({ queryKey: ['pages', projectId, appId] }),
    client.invalidateQueries({ queryKey: ['assets', projectId] }),
    client.invalidateQueries({ queryKey: redirectsKey(projectId, appId) }),
    // It has the names of the apps.
    client.invalidateQueries({ queryKey: applicationQueryOptions().queryKey }),
    client.invalidateQueries({
      queryKey: componentsQueryOptions(projectId).queryKey,
    }),
    client.invalidateQueries({
      queryKey: variablesQueryOptions(projectId).queryKey,
    }),
    reloadCollections(client, projectId),
  ]);
}

/** Its key lets the preview say why a draft was not added. */
export function acceptAppDraftMutationOptions(draftId: string) {
  return mutationOptions({
    mutationKey: ['accept-app-draft', draftId],
    mutationFn: acceptAppDraft,
    // Studio must know the app and what its pages use before it opens them.
    onSuccess: ({ id }, { data: { projectId } }, _result, { client }) =>
      refreshApp(client, projectId, id),
  });
}

/**
 * The pages of a new app that wait. The home page never does, also when the
 * agent made another page that after the person left it out.
 */
export function leftPages(
  pages: readonly { id: string; isHome: boolean }[],
  without: readonly string[],
) {
  return pages.flatMap(({ id, isHome }) =>
    !isHome && without.includes(id) ? [id] : [],
  );
}

/** Says what leaving out a page does, where there is one to leave out. */
export function leaveOutHint(pages: readonly unknown[]) {
  return pages.length > 1
    ? 'Pages you leave out stay in this draft.'
    : undefined;
}

/** What adding the chosen pages of a new app is called. */
export function addLabel(chosen: number, all: number) {
  return chosen === all ? 'Add to project' : `Add ${chosen} of ${all} pages`;
}
