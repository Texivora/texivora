import { useQuery } from '@tanstack/react-query';
import {
  ClientOnly,
  createFileRoute,
  Link,
  Navigate,
  Outlet,
  redirect,
  useLocation,
  useRouter,
} from '@tanstack/react-router';
import {
  defaultAppearance,
  defaultCanvasView,
  roleAllows,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { z } from 'zod';
import { useFillsHeader } from '../../../../../../-components/shell/header-slot';
import { useStudioTabs } from '../../../../../../-components/tabs/state';
import { appearanceQueryOptions } from '../../../../../../-utils/appearance';
import {
  applicationQueryOptions,
  loadStudioData,
  workspaceQueryOptions,
} from '../../../../../../-utils/queries';
import {
  updatePageSession,
  updatePaneZoom,
  usePageSession,
  useProjectSession,
} from '../../../../../../-utils/studio-session';
import { AfterPaint } from '../../../../../-components/after-paint';
import { DesktopOnly } from '../../../../../-components/editor/desktop-only';
import { PageEditorForm } from '../../../../../-components/editor/form';
import { EditorSkeleton } from '../../../../../-components/editor/skeleton';
import { PausedPages } from '../../../../../-components/paused-pages';
import { paneZoomId } from '../../../../../-components/split/state';
import {
  componentPage,
  componentsQueryOptions,
} from '../../../../../-utils/components';
import {
  firstPageId,
  isListedFirst,
  loadPage,
  prefetchEditor,
} from '../../../../../-utils/open-app';
import {
  pageQueryOptions,
  pagesQueryOptions,
} from '../../../../../-utils/pages';
import { isOpenApp } from '../../../../../-utils/parts';
import { querySearch } from '../../../../../-utils/query-search';
import { encodePane, noSplit, splitSearch } from '../../../../../-utils/split';

// Selection and zoom are kept per page in the Studio session instead, so
// they stay out of shared links.
const editorSearch = z.object({
  // `split` and `pages` are from links made before split view moved to the
  // project; they open the matching split.
  canvas: z.enum(['page', 'overview', 'split']).optional().catch(undefined),
  pages: z.array(z.string().uuid()).max(8).optional().catch(undefined),
  view: z.enum(['edit', 'preview']).optional().catch(undefined),
  inspector: z.enum(['open', 'closed', 'floating']).optional().catch(undefined),
  /** Shows each element's own values instead of its linked data. */
  placeholders: z.boolean().optional().catch(undefined),
  collapsedLists: z
    .array(z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/))
    .max(100)
    .optional()
    .catch(undefined),
  state: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,64}$/)
    .optional()
    .catch(undefined),
  stateOwner: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,64}$/)
    .optional()
    .catch(undefined),
  /** How the docked query is viewed, as on the Data screen. */
  ...querySearch.shape,
  /** The query dock under the canvas, open or covering it. */
  queryDock: z.enum(['open', 'full']).optional().catch(undefined),
  /** The variable whose query the dock shows. */
  queryVariable: z.uuid().optional().catch(undefined),
  /** The component whose main design the editor shows instead of the page. */
  component: z.uuid().optional().catch(undefined),
  /** The variable dialog: a new variable, or one variable's settings. */
  variable: z
    .union([z.literal('new'), z.uuid()])
    .optional()
    .catch(undefined),
});

export const Route = createFileRoute(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
)({
  validateSearch: editorSearch,
  beforeLoad: ({ params, search }) => {
    // Links from before split view moved to the project still open a split.
    if (search.canvas === 'split') {
      const beside = search.pages?.[0];
      throw redirect({
        to: '.',
        search: (previous) => ({
          ...previous,
          canvas: undefined,
          pages: undefined,
          layout: 'halves',
          slot: 0,
          panes: [
            beside
              ? encodePane({ kind: 'page', part: params.partId, page: beside })
              : null,
          ],
        }),
        replace: true,
      });
    }

    if (search.pages) {
      throw redirect({
        to: '.',
        search: (previous) => ({ ...previous, pages: undefined }),
        replace: true,
      });
    }
  },
  loader: async ({ context, params, preload }) => {
    const data = await loadStudioData(context.queryClient);
    const project = data.applications.find(
      (item) => item.id === params.projectId,
    );

    // Someone who cannot design never sees the editor, or that it exists.
    if (project && !roleAllows(project.role, 'design')) {
      throw redirect({
        to: '/projects/$projectId',
        params: { projectId: params.projectId },
        replace: true,
      });
    }

    if (
      project &&
      isOpenApp(project.parts, params.partId) &&
      roleAllows(project.role, 'design')
    ) {
      // The page itself is asked for first, before what surrounds it.
      const page = loadPage(context.queryClient, params, preload);
      prefetchEditor(context.queryClient, project, params.partId);

      const [shown] = await Promise.all([
        page.catch(() => undefined),
        context.queryClient
          .ensureQueryData(appearanceQueryOptions)
          .catch(() => undefined),
      ]);

      // Links to a project name the first page it had when they were drawn.
      // When that one was deleted since, the app opens at its first page now.
      const first =
        !shown && isListedFirst(project, params)
          ? await firstPageId(context.queryClient, project, params.partId)
          : undefined;

      if (first && first !== params.pageId) {
        throw redirect({
          to: '.',
          params: { ...params, pageId: first },
          search: true,
          replace: true,
        });
      }
    }
  },
  // The project shows at once, with the page's shape until the page is there.
  pendingComponent: EditorSkeleton,
  pendingMs: 50,
  pendingMinMs: 0,
  component: PageEditor,
});

function PageEditor() {
  useFillsHeader();

  return (
    <>
      <PageEditorContent />
      <Outlet />
    </>
  );
}

/** The editor, or why this page cannot be edited here. */
function PageEditorContent() {
  const { projectId, partId, pageId } = Route.useParams();
  const search = useLocation({ select: (location) => location.search });
  const { view, inspector, canvas, component } = editorSearch.parse(search);
  const zoom = usePageSession(projectId, pageId, 'zoom');
  const navigate = Route.useNavigate();
  const router = useRouter();
  const tabs = useStudioTabs();
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);
  const workspaces = useQuery(workspaceQueryOptions());
  // Unknown until the project list loads.
  const canEdit = project ? roleAllows(project.role, 'design') : undefined;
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
  const split = splitSearch.parse(search);
  const { layout } = split;
  // In a split, each pane keeps its own zoom, starting fitted, so a page
  // shown twice zooms apart.
  const zoomId = layout
    ? paneZoomId(tabs.currentId, split.slot ?? 0)
    : undefined;
  const paneZoom = useProjectSession(projectId, 'paneZoom');
  const shownZoom = zoomId ? paneZoom?.[zoomId] : zoom;
  // Split view as the chosen default opens a split around the page.
  const opensSplit = !canvas && !layout && defaultView === 'split';
  const pages = useQuery({
    ...pagesQueryOptions(projectId, partId),
    enabled: opensSplit,
  });
  const page = useQuery({
    ...pageQueryOptions(projectId, partId, pageId),
    enabled: supported && canEdit === true && !isMobile,
  });
  const components = useQuery({
    ...componentsQueryOptions(projectId),
    enabled: supported && canEdit === true && !isMobile,
  });
  const designed = components.data?.components.components.find(
    (item) => item.id === component,
  );

  if (opensSplit && pages.data && !isMobile) {
    // A sole other page opens beside this one, and a sole page beside
    // itself; otherwise the new pane offers a choice.
    const others = pages.data.filter((item) => item.id !== pageId);
    const beside =
      others.length === 1
        ? others[0]?.id
        : pages.data.length === 1
          ? pageId
          : undefined;

    return (
      <Navigate
        to='.'
        replace
        search={(previous) => ({
          ...previous,
          layout: 'halves',
          slot: 0,
          panes: [
            beside
              ? encodePane({ kind: 'page', part: partId, page: beside })
              : null,
          ],
        })}
      />
    );
  }

  if (isMobile) {
    return <DesktopOnly />;
  }

  // The loader sends anyone who cannot design back to the project.
  if (canEdit === false) {
    return null;
  }

  if (!supported) {
    return project && <PausedPages project={project} />;
  }

  if (page.isPending) {
    return <EditorSkeleton />;
  }

  if (page.isError) {
    return (
      <div role='alert' className='space-y-3 p-8'>
        <h2>This page could not be loaded</h2>
        <p>{page.error.message}</p>
        <Button className='cursor-pointer' onClick={() => void page.refetch()}>
          Retry page
        </Button>
      </div>
    );
  }

  if (component && components.isPending) {
    return (
      <p className='p-8' role='status'>
        Loading component…
      </p>
    );
  }

  if (component && !designed) {
    return (
      <div role='alert' className='space-y-3 p-8'>
        <h2>This component was not found</h2>
        <p>It may have been deleted, or it is not in this project.</p>
        <Button className='cursor-pointer' asChild>
          <Link
            to='.'
            search={(previous) => ({ ...previous, component: undefined })}
          >
            Back to the page
          </Link>
        </Button>
      </div>
    );
  }

  const editing =
    designed && components.data
      ? componentPage(projectId, partId, designed, components.data.revision)
      : page.data;

  return (
    // Unsaved drafts live in session storage, which the server cannot read,
    // so the editor renders after hydration.
    <ClientOnly fallback={<div aria-busy='true' className='flex-1' />}>
      <AfterPaint fallback={<EditorSkeleton />}>
        <PageEditorForm
          key={editing.id}
          kind={designed ? 'component' : 'page'}
          initialPage={editing}
          preview={view === 'preview'}
          inspector={inspector ?? 'open'}
          // A main design is edited alone.
          canvasMode={designed ? 'page' : canvasView}
          zoom={shownZoom}
          onFocusPage={(id, targetNode) => {
            // The page being opened keeps its own selection unless a node
            // is named. The overview keeps its zoom as focus moves.
            updatePageSession(projectId, id, {
              ...(canvasView === 'overview' && { zoom }),
              ...(targetNode && { selection: [targetNode] }),
            });

            // The page opens in the focused pane, so a split stays.
            void tabs.navigate(
              router.buildLocation({
                to: '/projects/$projectId/apps/$partId/pages/$pageId',
                params: { projectId, partId, pageId: id },
                search: { ...split, canvas, inspector },
              }).href,
            );
          }}
          onCanvasMode={(next) => {
            // Each view starts fitted, and choosing one ends a split.
            updatePageSession(projectId, pageId, { zoom: undefined });
            void navigate({
              resetScroll: false,
              search: (previous) => ({
                ...previous,
                ...noSplit,
                canvas: next,
              }),
            });
          }}
          onZoom={(next) =>
            zoomId
              ? updatePaneZoom(projectId, zoomId, next)
              : updatePageSession(projectId, pageId, { zoom: next })
          }
          onSelection={(selection) =>
            updatePageSession(projectId, editing.id, { selection })
          }
          onSelect={(id) =>
            updatePageSession(projectId, editing.id, { selection: [id] })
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
      </AfterPaint>
    </ClientOnly>
  );
}
