import { getRouteApi } from '@tanstack/react-router';
import type { ScopedPage } from '@texivora/kernel';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);

/** The page the editor has open, as a variable's scope reaches it. */
export function useEditedPage(): ScopedPage {
  const { partId, pageId } = pageRoute.useParams();

  return { id: pageId, partId };
}
