import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { pageRoleOf, rolePages } from '@texivora/kernel';
import {
  acceptAppEdits,
  previewSavedApp,
  reviewAppEdits,
} from '../../../../server/functions';
import { reloadCollections } from './collections';
import { componentsQueryOptions } from './components';
import { variablesQueryOptions } from './saved-variables';

export type AppEdits = Awaited<ReturnType<typeof reviewAppEdits>>;
export type EditedPage = AppEdits['pages'][number];

/** The pages a draft changes in an app, and the app's site with them. */
export function appEditsQueryOptions(projectId: string, draftId: string) {
  return queryOptions({
    queryKey: ['app-edits', projectId, draftId],
    queryFn: () => reviewAppEdits({ data: { projectId, draftId } }),
    staleTime: 0,
    retry: false,
  });
}

/** The app's site without the draft. The review reads it again with itself. */
export function savedAppQueryOptions(projectId: string, draftId: string) {
  return queryOptions({
    queryKey: ['app-edits', projectId, draftId, 'saved'],
    queryFn: () => previewSavedApp({ data: { projectId, draftId } }),
    staleTime: 0,
    retry: false,
  });
}

/** Its key lets the review say why pages were not accepted. */
export function acceptAppEditsMutationOptions(draftId: string) {
  return mutationOptions({
    mutationKey: ['accept-app-edits', draftId],
    mutationFn: acceptAppEdits,
    onSuccess: (
      { appId },
      { data: { projectId, draftId } },
      _result,
      { client },
    ) => {
      // An editor keeps the page it has. Without one, it loads the new one.
      client.removeQueries({ queryKey: ['page', projectId, appId] });

      return Promise.all([
        client.invalidateQueries({ queryKey: ['pages', projectId, appId] }),
        client.invalidateQueries({ queryKey: ['assets', projectId] }),
        client.invalidateQueries({
          queryKey: componentsQueryOptions(projectId).queryKey,
        }),
        client.invalidateQueries({
          queryKey: variablesQueryOptions(projectId).queryKey,
        }),
        reloadCollections(client, projectId),
        client.invalidateQueries({
          queryKey: appEditsQueryOptions(projectId, draftId).queryKey,
        }),
      ]);
    },
  });
}

/**
 * The file a site serves a page from. A page made for each item is shown with
 * the first one, and has no file while there are none.
 */
export function pageFile(files: { path: string }[], address: string) {
  const role = pageRoleOf(address);

  if (role) {
    return rolePages[role].file;
  }

  const [folder, item] = address.split(':');

  return item === undefined
    ? `${address && `${address}/`}index.html`
    : files.find(({ path }) => path.startsWith(folder!) && /\.html$/.test(path))
        ?.path;
}
