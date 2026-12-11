import { useQuery } from '@tanstack/react-query';
import {
  ClientOnly,
  createFileRoute,
  Outlet,
  useLocation,
  useRouter,
} from '@tanstack/react-router';
import { defaultAppearance, defaultCanvasView } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { z } from 'zod';
import { useStudioTabs } from '../-components/tabs/state';
import { appearanceQueryOptions } from '../-utils/appearance';
import {
  applicationQueryOptions,
  loadStudioData,
  workspaceQueryOptions,
} from '../-utils/queries';
import { updatePageSession, usePageSession } from '../-utils/studio-session';
import { DesktopOnly } from './-components/editor/desktop-only';
import { PageEditorForm } from './-components/editor/form';
import { PausedPages } from './-components/paused-pages';
import { pageQueryOptions } from './-utils/pages';
import { isOpenApp } from './-utils/parts';

// Selection, zoom and the focused pane are kept per page in the Studio
// session instead, so they stay out of shared links.
const editorSearch = z.object({
  canvas: z.enum(['page', 'overview', 'split']).optional().catch(undefined),
  pages: z.array(z.string().uuid()).max(8).optional().catch(undefined),
  view: z.enum(['edit', 'preview']).optional().catch(undefined),
  inspector: z.enum(['open', 'closed', 'floating']).optional().catch(undefined),
});

export const Route = createFileRoute(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
)({
  validateSearch: editorSearch,
  loader: async ({ context, params }) => {
    const data = await loadStudioData(context.queryClient);
    const project = data.applications.find(
      (item) => item.id === params.projectId,
    );

    if (
      project &&
      isOpenApp(project.parts, params.partId) &&
      data.workspaces.some((workspace) => workspace.id === project.workspaceId)
    ) {
      await Promise.all([
        context.queryClient
          .ensureQueryData(
            pageQueryOptions(params.projectId, params.partId, params.pageId),
          )
          .catch(() => undefined),
        context.queryClient
          .ensureQueryData(appearanceQueryOptions)
          .catch(() => undefined),
      ]);
    }
  },
  component: PageEditor,
});

function PageEditor() {
  const { projectId, partId, pageId } = Route.useParams();
  const search = useLocation({ select: (location) => location.search });
  const { view, inspector, canvas, pages } = editorSearch.parse(search);
  const {
    selection = [],
    zoom,
    sideZoom,
    pane,
  } = usePageSession(projectId, pageId);
  const node = selection.at(-1);
  const navigate = Route.useNavigate();
  const router = useRouter();
  const tabs = useStudioTabs();
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);
  const workspaces = useQuery(workspaceQueryOptions());
  const canEdit = workspaces.data?.some(
    (workspace) => workspace.id === project?.workspaceId,
  );
  const supported = !!project && isOpenApp(project.parts, partId);
  const appearance = useQuery(appearanceQueryOptions);
  // A link that names no view opens the one chosen for this project.
  const defaultView = defaultCanvasView({
    project: project?.canvasView ?? null,
    workspace:
      workspaces.data?.find(
        (workspace) => workspace.id === project?.workspaceId,
      )?.canvasView ?? null,
    user: appearance.data?.canvasView ?? defaultAppearance.canvasView,
  });
  const canvasView = canvas ?? defaultView;
  const isMobile = useIsMobile();
  const page = useQuery({
    ...pageQueryOptions(projectId, partId, pageId),
    enabled: supported && canEdit === true && !isMobile,
  });

  return (
    <>
      {isMobile ? (
        <DesktopOnly />
      ) : canEdit === false ? (
        <div className='p-8'>
          <h2>Page unavailable</h2>
          <p>You do not have permission to edit pages in this project.</p>
        </div>
      ) : !supported ? (
        project && <PausedPages project={project} partId={partId} />
      ) : page.isPending ? (
        <p className='p-8' role='status'>
          Loading page…
        </p>
      ) : page.isError ? (
        <div role='alert' className='space-y-3 p-8'>
          <h2>This page could not be loaded</h2>
          <p>{page.error.message}</p>
          <Button
            className='cursor-pointer'
            onClick={() => void page.refetch()}
          >
            Retry page
          </Button>
        </div>
      ) : (
        // Unsaved drafts live in session storage, which the server cannot
        // read, so the editor renders after hydration.
        <ClientOnly fallback={<div aria-busy='true' className='flex-1' />}>
          <PageEditorForm
            key={pageId}
            initialPage={page.data}
            selectedId={node}
            preview={view === 'preview'}
            inspector={inspector ?? 'open'}
            canvasMode={canvasView}
            openPages={pages ?? []}
            zoom={zoom}
            sideZoom={sideZoom}
            focusedPane={pane ?? 'left'}
            selectedIds={selection}
            onFocusPage={(id, pane, targetNode, mode) => {
              // The page being opened keeps its own selection unless a node
              // is named. In Page view it keeps its own zoom too; otherwise
              // the panes keep theirs while focus moves between them.
              updatePageSession(projectId, id, {
                pane,
                ...((mode ?? canvasView) !== 'page' && { zoom, sideZoom }),
                ...(targetNode && { selection: [targetNode] }),
              });

              void tabs.navigate(
                router.buildLocation({
                  to: '/projects/$projectId/apps/$partId/pages/$pageId',
                  params: { projectId, partId, pageId: id },
                  search: {
                    canvas: mode ?? canvasView,
                    pages: id === pageId ? pages : [pageId],
                    inspector,
                  },
                }).href,
              );
            }}
            onCanvasMode={(canvas, companion) => {
              updatePageSession(projectId, pageId, {
                pane: 'left',
                zoom: undefined,
                sideZoom: undefined,
              });
              void navigate({
                resetScroll: false,
                search: (previous) => ({
                  ...previous,
                  canvas,
                  pages: companion ? [companion] : [],
                }),
              });
            }}
            onOpenPages={(pages) =>
              void navigate({
                resetScroll: false,
                search: (previous) => ({ ...previous, pages }),
              })
            }
            onZoom={(zoom, pane = 'left') =>
              updatePageSession(projectId, pageId, {
                [pane === 'right' ? 'sideZoom' : 'zoom']: zoom,
              })
            }
            onSelection={(selection) =>
              updatePageSession(projectId, pageId, { selection })
            }
            onSelect={(id) =>
              updatePageSession(projectId, pageId, { selection: [id] })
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
            onInspector={(next) =>
              navigate({
                resetScroll: false,
                search: (previous) => ({
                  ...previous,
                  inspector:
                    next ??
                    (inspector === undefined || inspector === 'open'
                      ? 'closed'
                      : 'open'),
                }),
              })
            }
          />
        </ClientOnly>
      )}
      <Outlet />
    </>
  );
}
