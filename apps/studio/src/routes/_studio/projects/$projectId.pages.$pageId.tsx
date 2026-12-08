import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Outlet } from '@tanstack/react-router';
import { supportsPages } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { z } from 'zod';
import {
  applicationQueryOptions,
  loadStudioData,
  workspaceQueryOptions,
} from '../-utils/queries';
import { PageEditorForm } from './-components/editor/form';
import { pageQueryOptions } from './-utils/pages';

const editorSearch = z.object({
  node: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,64}$/)
    .optional()
    .catch(undefined),
  view: z.enum(['edit', 'preview']).optional().catch(undefined),
  inspector: z.enum(['open', 'closed', 'floating']).optional().catch(undefined),
});

export const Route = createFileRoute(
  '/_studio/projects/$projectId/pages/$pageId',
)({
  validateSearch: editorSearch,
  loader: async ({ context, params }) => {
    const data = await loadStudioData(context.queryClient);
    const project = data.applications.find(
      (item) => item.id === params.projectId,
    );

    if (
      project &&
      supportsPages(project.type) &&
      data.workspaces.some((workspace) => workspace.id === project.workspaceId)
    ) {
      await context.queryClient
        .ensureQueryData(pageQueryOptions(params.projectId, params.pageId))
        .catch(() => undefined);
    }
  },
  component: PageEditor,
});

function PageEditor() {
  const { projectId, pageId } = Route.useParams();
  const { node, view, inspector } = Route.useSearch();
  const navigate = Route.useNavigate();
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);
  const workspaces = useQuery(workspaceQueryOptions());
  const canEdit = workspaces.data?.some(
    (workspace) => workspace.id === project?.workspaceId,
  );
  const supported = !!project && supportsPages(project.type);
  const page = useQuery({
    ...pageQueryOptions(projectId, pageId),
    enabled: supported && canEdit === true,
  });

  return (
    <>
      {!canEdit ? (
        <div className='p-8'>
          <h2>Page unavailable</h2>
          <p>You do not have permission to edit pages in this project.</p>
        </div>
      ) : !supported ? (
        <div className='p-8'>
          <h2 className='text-lg font-semibold'>Pages are paused</h2>
          <p className='mt-2 text-sm text-muted-foreground'>
            Your pages are preserved. Switch this project to Application or
            Static site to continue editing.
          </p>
        </div>
      ) : page.isPending ? (
        <p className='p-8' role='status'>
          Loading page…
        </p>
      ) : page.isError ? (
        <div role='alert' className='space-y-3 p-8'>
          <h2>Page unavailable</h2>
          <p>
            This page is unavailable or you do not have permission to edit it.
          </p>
          <Button
            className='cursor-pointer'
            onClick={() => void page.refetch()}
          >
            Retry page
          </Button>
        </div>
      ) : (
        <PageEditorForm
          key={pageId}
          initialPage={page.data}
          selectedId={node}
          preview={view === 'preview'}
          inspector={inspector ?? 'open'}
          onSelect={(id) =>
            void navigate({
              resetScroll: false,
              search: (previous) => ({ ...previous, node: id }),
            })
          }
          onPreview={() =>
            void navigate({
              resetScroll: false,
              search: (previous) => ({
                ...previous,
                view: view === 'preview' ? 'edit' : 'preview',
              }),
            })
          }
          onQuickInspector={(open) =>
            void navigate({
              resetScroll: false,
              search: (previous) => ({
                ...previous,
                inspector: open ? 'floating' : 'closed',
              }),
            })
          }
          onInspector={() =>
            void navigate({
              resetScroll: false,
              search: (previous) => ({
                ...previous,
                inspector:
                  inspector === undefined || inspector === 'open'
                    ? 'closed'
                    : 'open',
              }),
            })
          }
        />
      )}
      <Outlet />
    </>
  );
}
