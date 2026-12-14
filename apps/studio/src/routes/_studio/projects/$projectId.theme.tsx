import { useQuery } from '@tanstack/react-query';
import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { applicationQueryOptions } from '../-utils/queries';
import { ThemeEditor } from './-components/theme/editor';
import { themeQueryOptions } from './-utils/theme';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export const Route = createFileRoute('/_studio/projects/$projectId/theme')({
  loader: ({ context, params }) =>
    context.queryClient
      .ensureQueryData(themeQueryOptions(params.projectId))
      .catch(() => undefined),
  component: Theme,
});

function Theme() {
  const { projectId } = Route.useParams();
  const { workspaces } = projectRoute.useLoaderData();
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);
  // Owners edit the theme; people it is shared with see it.
  const canManage = workspaces.some(
    (workspace) => workspace.id === project?.workspaceId,
  );

  return <ThemeEditor projectId={projectId} canManage={canManage} />;
}
