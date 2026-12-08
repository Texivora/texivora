import { useQuery } from '@tanstack/react-query';
import {
  createFileRoute,
  Outlet,
  useLocation,
  useRouter,
} from '@tanstack/react-router';
import { supportsPages } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { z } from 'zod';
import { useStudioTabs } from '../-components/tabs/state';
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
  canvas: z.enum(['page', 'overview', 'split']).optional().catch(undefined),
  pages: z.array(z.string().uuid()).max(8).optional().catch(undefined),
  zoom: z.number().min(0.05).max(4).optional().catch(undefined),
  sideZoom: z.number().min(0.05).max(4).optional().catch(undefined),
  pane: z.enum(['left', 'right']).optional().catch(undefined),
  selection: z
    .array(z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/))
    .max(100)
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
  const search = useLocation({ select: (location) => location.search });
  const {
    node,
    view,
    inspector,
    canvas,
    pages,
    zoom,
    sideZoom,
    pane,
    selection,
  } = editorSearch.parse(search);
  const navigate = Route.useNavigate();
  const router = useRouter();
  const tabs = useStudioTabs();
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
          canvasMode={canvas ?? 'page'}
          openPages={pages ?? []}
          zoom={zoom}
          sideZoom={sideZoom}
          focusedPane={pane ?? 'left'}
          selectedIds={selection ?? (node ? [node] : [])}
          onFocusPage={(id, pane, targetNode) => {
            tabs.setSelection(
              `${projectId}/${pageId}`,
              selection ?? (node ? [node] : []),
            );
            const destinationSelection = targetNode
              ? [targetNode]
              : (tabs.getSelection(`${projectId}/${id}`) ??
                tabs.getDraft(`${projectId}/${id}`)?.selection);

            void tabs.navigate(
              router.buildLocation({
                to: '/projects/$projectId/pages/$pageId',
                params: { projectId, pageId: id },
                search: {
                  canvas: canvas ?? 'page',
                  pages: [pageId],
                  pane,
                  zoom,
                  sideZoom,
                  inspector,
                  projectSidebar: search.projectSidebar,
                  node: destinationSelection?.at(-1),
                  selection: destinationSelection,
                },
              }).href,
            );
          }}
          onCanvasMode={(canvas, companion) =>
            void navigate({
              resetScroll: false,
              search: (previous) => ({
                ...previous,
                canvas,
                pages: companion ? [companion] : [],
                pane: 'left',
                zoom: undefined,
                sideZoom: undefined,
              }),
            })
          }
          onOpenPages={(pages) =>
            void navigate({
              resetScroll: false,
              search: (previous) => ({ ...previous, pages }),
            })
          }
          onZoom={(zoom, pane = 'left') =>
            void navigate({
              resetScroll: false,
              replace: true,
              search: (previous) => ({
                ...previous,
                [pane === 'right' ? 'sideZoom' : 'zoom']: zoom,
              }),
            })
          }
          onSelection={(selection) =>
            void navigate({
              resetScroll: false,
              search: (previous) => ({
                ...previous,
                selection,
                node: selection.at(-1),
              }),
            })
          }
          onSelect={(id) =>
            void navigate({
              resetScroll: false,
              search: (previous) => ({
                ...previous,
                node: id,
                selection: [id],
              }),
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
