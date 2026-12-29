import { useQuery } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { allowsActions } from '@texivora/kernel';
import { useFillsHeader } from '../../../../-components/shell/header-slot';
import {
  applicationQueryOptions,
  loadStudioData,
} from '../../../../-utils/queries';
import { EditorSkeleton } from '../../../-components/editor/skeleton';
import { PausedPages } from '../../../-components/paused-pages';
import { firstPageId, prefetchEditor } from '../../../-utils/open-app';
import { isOpenApp } from '../../../-utils/parts';

/** Opens an app at its first page, the page it was created with. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/apps/$partId/',
)({
  loader: async ({ context, params }) => {
    const data = await loadStudioData(context.queryClient);
    const project = data.applications.find(
      (item) => item.id === params.projectId,
    );

    // Someone who cannot design never sees the editor, or that it exists.
    if (project && !allowsActions(project.actions, 'editor.editPages')) {
      throw redirect({
        to: '/projects/$projectId',
        params: { projectId: params.projectId },
        replace: true,
      });
    }

    if (!project || !isOpenApp(project.parts, params.partId)) {
      return;
    }

    // The page itself is asked for first, before what surrounds it.
    const opening = firstPageId(context.queryClient, project, params.partId);
    prefetchEditor(context.queryClient, project, params.partId);
    const first = await opening;

    if (first) {
      throw redirect({
        to: '/projects/$projectId/apps/$partId/pages/$pageId',
        params: { ...params, pageId: first },
        search: true,
        replace: true,
      });
    }
  },
  // The project shows at once, with the page's shape until the page is there.
  pendingComponent: EditorSkeleton,
  pendingMs: 50,
  pendingMinMs: 0,
  component: App,
});

function App() {
  useFillsHeader();

  const { projectId } = Route.useParams();
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);

  // The loader sends anyone who cannot design back to the project.
  if (!project || !allowsActions(project.actions, 'editor.editPages')) {
    return null;
  }

  return <PausedPages project={project} />;
}
