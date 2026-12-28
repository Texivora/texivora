import {
  keepPreviousData,
  mutationOptions,
  queryOptions,
} from '@tanstack/react-query';
import {
  acceptAppEdits,
  previewSavedApp,
  publishSavedSite,
  reviewAppEdits,
  updateSites,
} from '../../../../server/functions';
import { applicationQueryOptions } from '../../-utils/queries';
import { reloadCollections } from './collections';
import { componentsQueryOptions } from './components';
import { redirectsKey } from './redirects';
import { variablesQueryOptions } from './saved-variables';
import { withSiteNotice } from './site-notice';

export type AppEdits = Awaited<ReturnType<typeof reviewAppEdits>>;
export type EditedPage = AppEdits['pages'][number];
export type EditedComponent = AppEdits['components'][number];
export type EditedVariable = AppEdits['variables'][number];
export type EditedCollection = AppEdits['collections'][number];
export type EditedItem = AppEdits['items'][number];
export type RemovedThing = AppEdits['removed'][number];
export type EditedName = NonNullable<AppEdits['rename']>;
export type EditedRedirects = NonNullable<AppEdits['redirects']>;
/** Something that a draft changes or deletes. */
export type AppEdit =
  | EditedPage
  | EditedComponent
  | EditedVariable
  | EditedCollection
  | EditedItem
  | EditedName
  | EditedRedirects
  | RemovedThing;

/** Everything a person decides on by itself. */
export function editsOf({
  pages,
  components,
  variables,
  collections,
  items,
  removed,
  rename,
  redirects,
}: AppEdits): AppEdit[] {
  return [
    ...removed,
    ...pages,
    ...components,
    ...variables,
    ...collections,
    ...items,
    ...[rename, redirects].filter((edit) => edit !== undefined),
  ];
}

/** Whether a draft deletes it, so that there is nothing to see of it after. */
export function isRemoved(edit: AppEdit | undefined): edit is RemovedThing {
  return edit !== undefined && 'kind' in edit;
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

/**
 * The app's site without the draft. It has what a version of the draft
 * changes, so another version reads it again.
 */
export function savedAppQueryOptions(
  projectId: string,
  draftId: string,
  version: string | undefined,
) {
  return queryOptions({
    queryKey: ['app-edits', projectId, draftId, 'saved', version],
    queryFn: () => previewSavedApp({ data: { projectId, draftId } }),
    enabled: version !== undefined,
    placeholderData: keepPreviousData,
    staleTime: 0,
    retry: false,
  });
}

/**
 * Accepts changes, then publishes the app if it does that by itself, and
 * updates every site that shows what changed in the project's content.
 */
async function acceptAndPublish(input: Parameters<typeof acceptAppEdits>[0]) {
  const accepted = await acceptAppEdits(input);
  const { appId, collectionIds, isDrawn } = accepted;
  const { projectId } = input.data;
  // The changes are saved by now, whatever becomes of the site.
  const autoPublish = isDrawn
    ? await publishSavedSite({
        data: { projectId, partId: appId },
      }).catch(() => ({
        published: false as const,
        message: 'The site could not be published.',
      }))
    : null;

  const siteUpdate =
    collectionIds.length > 0
      ? await updateSites({ data: { projectId, collectionIds } }).catch(() => ({
          updated: false as const,
          message: 'The site could not be updated.',
        }))
      : null;

  return { ...accepted, autoPublish, siteUpdate };
}

/** Its key lets the review say why changes were not accepted. */
export function acceptAppEditsMutationOptions(draftId: string) {
  const mutationFn = withSiteNotice(acceptAndPublish);

  return mutationOptions({
    mutationKey: ['accept-app-edits', draftId],
    mutationFn,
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
        client.invalidateQueries({ queryKey: redirectsKey(projectId, appId) }),
        // It has the names of the apps.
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
        // Without any left, the draft is gone and so is its review.
        left > 0 &&
          client.invalidateQueries({
            queryKey: appEditsQueryOptions(projectId, draftId).queryKey,
          }),
      ]);
    },
  });
}

/** What accepting the chosen ones of all changes is called. */
export function acceptLabel(chosen: number, all: number) {
  return chosen === all ? 'Accept all' : `Accept ${chosen} of ${all}`;
}

/** What accepting the chosen changes does to a collection's live items. */
export function itemEffects(
  { emptied, missing }: Pick<EditedCollection, 'emptied' | 'missing'>,
  chosen: readonly string[],
) {
  function countChosen(itemIds: readonly string[]) {
    return itemIds.filter((id) => chosen.includes(id)).length;
  }

  return {
    // An item that is deleted too has nothing left to empty.
    emptying: emptied
      .map(({ lost, examples, deleted, filledBy, ...field }) => {
        const kept = deleted.filter(({ id }) => !chosen.includes(id));

        return {
          ...field,
          lost: lost - deleted.length + kept.length,
          filled: countChosen(filledBy),
          example: [examples, ...kept.map((item) => item.examples)].flat()[0],
        };
      })
      .filter(({ lost }) => lost > 0),
    lacking: missing
      .map(({ items, filledBy, deletedBy, ...field }) => ({
        ...field,
        items: items - countChosen(filledBy) - countChosen(deletedBy),
      }))
      .filter(({ items }) => items > 0),
  };
}
