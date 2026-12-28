import { mutationOptions, queryOptions } from '@tanstack/react-query';
import {
  acceptAppEdits,
  previewSavedApp,
  publishSavedSite,
  reviewAppEdits,
} from '../../../../server/functions';
import { reloadCollections } from './collections';
import { componentsQueryOptions } from './components';
import { variablesQueryOptions } from './saved-variables';

export type AppEdits = Awaited<ReturnType<typeof reviewAppEdits>>;
export type EditedPage = AppEdits['pages'][number];
export type EditedComponent = AppEdits['components'][number];
export type EditedVariable = AppEdits['variables'][number];
/** Something that a draft changes. */
export type AppEdit = EditedPage | EditedComponent | EditedVariable;

/** Everything a person decides on by itself. */
export function editsOf({ pages, components, variables }: AppEdits): AppEdit[] {
  return [...pages, ...components, ...variables];
}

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

/** Accepts changes, then publishes the app if it does that by itself. */
async function acceptAndPublish(input: Parameters<typeof acceptAppEdits>[0]) {
  const accepted = await acceptAppEdits(input);
  const { projectId } = input.data;
  // The changes are saved by now, whatever becomes of the site.
  const autoPublish = await publishSavedSite({
    data: { projectId, partId: accepted.appId },
  }).catch(() => ({
    published: false as const,
    message: 'The site could not be published.',
  }));

  return { ...accepted, autoPublish };
}

/** Its key lets the review say why changes were not accepted. */
export function acceptAppEditsMutationOptions(draftId: string) {
  return mutationOptions({
    mutationKey: ['accept-app-edits', draftId],
    mutationFn: acceptAndPublish,
    onSuccess: (
      { appId, left },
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
        // Without any left, the draft is gone and so is its review.
        left > 0 &&
          client.invalidateQueries({
            queryKey: appEditsQueryOptions(projectId, draftId).queryKey,
          }),
      ]);
    },
  });
}
