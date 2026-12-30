import type { QueryClient } from '@tanstack/react-query';
import { editor } from '@texivora/editor-plugin';
import { allowsActions } from '@texivora/kernel';
import { contributionsTo } from '@texivora/plugin-sdk';
import { includedFeatures, loadViews } from '../../../../lib/plugins';
import type { listProjects } from '../../../../server/functions';
import { collectionsQueryOptions } from './collections';
import { componentsQueryOptions } from './components';
import { limitsQueryOptions } from './element-limits';
import { pageQueryOptions, pagesQueryOptions } from './pages';
import { backendPart } from './parts';
import { releasesQueryOptions } from './releases';
import { variablesQueryOptions } from './saved-variables';
import { themeQueryOptions } from './theme';

type Project = Awaited<ReturnType<typeof listProjects>>[number];
type PageParams = { projectId: string; partId: string; pageId: string };

/**
 * Loads a page, or uses the one loaded before. Pointing at a link to a page
 * loads it again once it is old, so the click after it opens the latest, and
 * so does opening one that changed elsewhere. A page that is open keeps what
 * it shows.
 */
export function loadPage(
  queryClient: QueryClient,
  { projectId, partId, pageId }: PageParams,
  preload: boolean,
) {
  const options = pageQueryOptions(projectId, partId, pageId);
  const loaded = queryClient
    .getQueryCache()
    .find({ queryKey: options.queryKey });
  const open = loaded?.isActive();

  if (loaded?.state.isInvalidated && !open) {
    // The editor would start from it while the new one loads.
    queryClient.removeQueries({ queryKey: options.queryKey, exact: true });
  }

  return preload && !open
    ? queryClient.fetchQuery(options)
    : queryClient.ensureQueryData(options);
}

/** Whether the project list names this page as the one its app opens at. */
function isListedFirst(
  project: Project,
  { partId, pageId }: Pick<PageParams, 'partId' | 'pageId'>,
) {
  return project.parts.some(
    (part) => part.id === partId && part.firstPageId === pageId,
  );
}

/** The page an app opens at, or undefined while it has none. */
export async function firstPageId(
  queryClient: QueryClient,
  project: Project,
  partId: string,
) {
  const options = pagesQueryOptions(project.id, partId);
  const listed = queryClient.getQueryData<{ id: string }[]>(options.queryKey);

  if (listed) {
    return listed.at(0)?.id;
  }

  // The project list names the page, so it loads at once. Someone else may
  // have deleted it since, and then the app's pages say which is first now.
  const pageId = project.parts.find((part) => part.id === partId)?.firstPageId;
  const page =
    pageId &&
    (await queryClient
      .ensureQueryData(pageQueryOptions(project.id, partId, pageId))
      .catch(() => undefined));

  if (page) {
    return page.id;
  }

  const pages = await queryClient.ensureQueryData(options).catch(() => []);

  return pages.at(0)?.id;
}

/**
 * The page to open instead of one that did not load, or undefined when that one
 * is there and only failed. Someone may have deleted it, or it is hidden from
 * you. Links to a project name the first page it had when they were drawn.
 */
export async function pageInstead(
  queryClient: QueryClient,
  project: Project,
  { partId, pageId }: Pick<PageParams, 'partId' | 'pageId'>,
) {
  // The list from before may still have a page that is gone.
  const pages = await queryClient
    .fetchQuery({ ...pagesQueryOptions(project.id, partId), staleTime: 0 })
    .catch(() => []);

  return pages.some(({ id }) => id === pageId) ? undefined : pages.at(0)?.id;
}

/**
 * Starts loading what the editor shows around a page, all at once. What was
 * loaded before stays, since the editor refreshes it when it opens.
 */
export function prefetchEditor(
  queryClient: QueryClient,
  project: Project,
  partId: string,
) {
  const backend = backendPart(project.parts);

  // What plugins draw beside a page is then there with the rest.
  for (const { plugin } of includedFeatures) {
    if (contributionsTo(plugin, editor, 'pageSettings').length > 0) {
      void loadViews(plugin);
    }
  }

  for (const loading of [
    queryClient.ensureQueryData(pagesQueryOptions(project.id, partId)),
    queryClient.ensureQueryData(componentsQueryOptions(project.id)),
    queryClient.ensureQueryData(limitsQueryOptions(project.id)),
    queryClient.ensureQueryData(themeQueryOptions(project.id)),
    queryClient.ensureQueryData(variablesQueryOptions(project.id)),
    allowsActions(project.actions, 'workspace.publishSite') &&
      queryClient.ensureQueryData(releasesQueryOptions(project.id, partId)),
    backend &&
      queryClient.ensureQueryData(
        collectionsQueryOptions(project.id, backend.id),
      ),
  ]) {
    // The editor loads it again and shows what failed.
    if (loading) {
      loading.catch(() => undefined);
    }
  }
}
