import { useQueries, useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  useResizableLayout,
} from '@texivora/ui/components/resizable';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { cn } from '@texivora/ui/lib/utils';
import { History, LayoutPanelLeft, Palette, X } from 'lucide-react';
import { type ComponentProps, Fragment, type ReactNode } from 'react';
import { useResourceLabel } from '../../../-components/tabs/label';
import { useStudioTabs } from '../../../-components/tabs/state';
import { applicationQueryOptions } from '../../../-utils/queries';
import {
  updatePaneZoom,
  useProjectSession,
} from '../../../-utils/studio-session';
import { useVariableDraft } from '../../-hooks/variable-draft';
import { pagesQueryOptions } from '../../-utils/pages';
import { isOpenApp, partDetails } from '../../-utils/parts';
import {
  type PaneResource,
  paneHref,
  paneResource,
  type SplitLayoutId,
  samePane,
  splitLayoutIds,
  splitLayouts,
  zoneName,
} from '../../-utils/split';
import { PaneBoundary } from '../../$projectId/-layout';
import { useCanvasTheme } from '../editor/canvas/theme';
import { CanvasViewport } from '../editor/canvas/viewport';
import { CompanionBoard } from '../editor/companion';
import { ReleasesViewSkeleton } from '../releases-skeleton';
import { ReleasesView } from '../releases-view';
import { ThemePreview } from '../theme/preview';
import { paneZoomId, splitSizesId, splitSizesStorage, useSplit } from './state';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * A project tab's content, split into panes when the URL names a layout.
 * The focused pane is the route (`children`); the others show their
 * resources until one click focuses them.
 */
export function SplitView({ children }: { children: ReactNode }) {
  const { projectId } = projectRoute.useParams();
  const split = useSplit(projectId);
  const tabs = useStudioTabs();
  const isMobile = useIsMobile();
  const layout = split.layout ?? 'halves';
  const sizes = splitLayouts[layout].sizes;
  const sizesId = splitSizesId(tabs.currentId, layout);
  const sizesLayout = useResizableLayout({
    id: sizesId,
    panelIds: sizes.map((_, index) => `zone-${index}`),
    storage: splitSizesStorage,
  });

  // Phones show the focused pane alone.
  if (!split.zones || isMobile) {
    return (
      <div className='@container/pane h-full min-h-0 min-w-0 overflow-hidden'>
        {children}
      </div>
    );
  }

  const count = split.zones.length;

  return (
    <ResizablePanelGroup
      key={sizesId}
      orientation='horizontal'
      defaultLayout={sizesLayout.defaultLayout}
      onLayoutChanged={sizesLayout.onLayoutChanged}
      role='group'
      aria-label='Split view'
      className='min-h-0'
    >
      {split.zones.map((zone, index) => {
        const focused = index === split.slot;
        const name = zoneName(index, count);

        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a zone is a position in the layout, so its index is its identity.
          <Fragment key={`zone-${index}`}>
            {index > 0 && <ResizableHandle withHandle />}
            <ResizablePanel
              id={`zone-${index}`}
              defaultSize={String(sizes[index])}
              minSize='20'
              className='min-w-0'
            >
              <SplitPane
                aria-label={`${name} pane`}
                data-focused={focused ? '' : undefined}
              >
                {zone ? (
                  <ResourcePaneHeader
                    resource={zone}
                    focused={focused}
                    onFocus={() => void split.focus(index)}
                  >
                    {focused && (
                      <LayoutMenu
                        layout={layout}
                        onLayout={(next) => void split.setLayout(next)}
                      />
                    )}
                    <ClosePane
                      resource={zone}
                      onClose={() => void split.close(index)}
                    />
                  </ResourcePaneHeader>
                ) : (
                  <SplitPaneHeader>
                    <span className='min-w-0 flex-1 truncate px-2 text-xs text-muted-foreground'>
                      Empty pane
                    </span>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-sm'
                      aria-label='Close empty pane'
                      className='cursor-pointer'
                      onClick={() => void split.close(index)}
                    >
                      <X />
                    </Button>
                  </SplitPaneHeader>
                )}
                {/* Resources lay out by the pane's width, not the window's. */}
                <div className='@container/pane min-h-0 flex-1'>
                  {focused ? (
                    children
                  ) : zone ? (
                    <ResourcePane
                      resource={zone}
                      zone={name}
                      zoomId={paneZoomId(tabs.currentId, index)}
                      editable={!samePane(zone, split.focused)}
                      onFocus={(options) => void split.focus(index, options)}
                    />
                  ) : (
                    <PaneChooser
                      onChoose={(resource) =>
                        void split.replace(index, resource)
                      }
                    />
                  )}
                </div>
              </SplitPane>
            </ResizablePanel>
          </Fragment>
        );
      })}
    </ResizablePanelGroup>
  );
}

export function SplitPane({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      className={cn(
        'flex h-full min-h-0 min-w-0 flex-col border-t-2 border-transparent data-focused:border-primary',
        className,
      )}
      {...props}
    />
  );
}

export function SplitPaneHeader({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex h-9 shrink-0 items-center gap-1 border-b px-1',
        className,
      )}
      {...props}
    />
  );
}

function ResourcePaneHeader({
  resource,
  focused,
  onFocus,
  children,
}: {
  resource: PaneResource;
  focused: boolean;
  onFocus: () => void;
  children: ReactNode;
}) {
  const { projectId } = projectRoute.useParams();
  const label = useResourceLabel(paneHref(projectId, resource));
  const title = (
    <>
      {label.icon}
      <span className='truncate'>{label.name}</span>
      {label.description && (
        <span className='truncate text-muted-foreground'>
          {label.description}
        </span>
      )}
    </>
  );

  return (
    <SplitPaneHeader>
      {focused ? (
        <p
          aria-current='true'
          className='flex min-w-0 flex-1 items-center gap-2 px-2 text-xs'
        >
          {title}
        </p>
      ) : (
        <Button
          type='button'
          variant='ghost'
          size='sm'
          aria-label={`Focus ${label.name}`}
          className='h-7 min-w-0 flex-1 cursor-pointer justify-start gap-2 px-2 text-xs font-normal'
          onClick={onFocus}
        >
          {title}
        </Button>
      )}
      {children}
    </SplitPaneHeader>
  );
}

function ClosePane({
  resource,
  onClose,
}: {
  resource: PaneResource;
  onClose: () => void;
}) {
  const { projectId } = projectRoute.useParams();
  const label = useResourceLabel(paneHref(projectId, resource));

  return (
    <Button
      type='button'
      variant='ghost'
      size='icon-sm'
      aria-label={`Close ${label.name} pane`}
      className='cursor-pointer'
      onClick={onClose}
    >
      <X />
    </Button>
  );
}

/** A layout drawn as its zones, for choosing between layouts. */
function LayoutIcon({ layout }: { layout: SplitLayoutId }) {
  return (
    <span aria-hidden className='flex h-3.5 w-5 gap-px'>
      {splitLayouts[layout].sizes.map((size, index) => (
        <span
          // Zones keep their order.
          // biome-ignore lint/suspicious/noArrayIndexKey: zones are positional.
          key={index}
          className='rounded-[2px] border border-current'
          style={{ flexGrow: size }}
        />
      ))}
    </span>
  );
}

function LayoutMenu({
  layout,
  onLayout,
}: {
  layout: SplitLayoutId;
  onLayout: (layout: SplitLayoutId) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='icon-sm'
          aria-label='Split layout'
          className='cursor-pointer'
        >
          <LayoutPanelLeft />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        <DropdownMenuLabel>Layout</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={layout}
          onValueChange={(value) => {
            const next = splitLayoutIds.find((id) => id === value);

            if (next) {
              onLayout(next);
            }
          }}
        >
          {splitLayoutIds.map((id) => (
            <DropdownMenuRadioItem
              key={id}
              value={id}
              className='cursor-pointer gap-2'
            >
              <LayoutIcon layout={id} />
              {splitLayouts[id].label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** What an unfocused pane shows, by the kind of its resource. */
function ResourcePane({
  resource,
  zone,
  zoomId,
  editable,
  onFocus,
}: {
  resource: PaneResource;
  zone: string;
  zoomId: string;
  /** Whether drawing here edits the page; not when it is also focused. */
  editable: boolean;
  onFocus: (options?: { node?: string; resource?: PaneResource }) => void;
}) {
  if (resource.kind === 'theme') {
    return <ThemePane onFocus={() => onFocus()} />;
  }

  if (resource.kind === 'variable') {
    return (
      <VariablePane variableId={resource.variable} onFocus={() => onFocus()} />
    );
  }

  return resource.kind === 'page' ? (
    <PagePane
      partId={resource.part}
      pageId={resource.page}
      zone={zone}
      zoomId={zoomId}
      editable={editable}
      onFocus={(node) => onFocus(node ? { node } : undefined)}
    />
  ) : (
    // One click focuses the pane, opening the release that was clicked.
    // The preview frame lets clicks through to the pane.
    <div
      className='flex h-full min-h-0 flex-col [&_iframe]:pointer-events-none'
      onClickCapture={(event) => {
        // Menus opened here are portaled elsewhere; their items act alone.
        if (
          !(event.target instanceof Node) ||
          !event.currentTarget.contains(event.target)
        ) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();
        const link =
          event.target instanceof Element
            ? event.target.closest('a[href]')?.getAttribute('href')
            : undefined;
        const clicked = link ? paneResource(link) : undefined;
        onFocus(
          clicked?.kind === 'release' && clicked.part === resource.part
            ? { resource: clicked }
            : undefined,
        );
      }}
    >
      <PaneBoundary subject='releases' loading={<ReleasesViewSkeleton />}>
        <ReleasesView
          partId={resource.part}
          releaseId={resource.kind === 'release' ? resource.release : undefined}
        />
      </PaneBoundary>
    </div>
  );
}

function PagePane({
  partId,
  pageId,
  zone,
  zoomId,
  editable,
  onFocus,
}: {
  partId: string;
  pageId: string;
  zone: string;
  zoomId: string;
  editable: boolean;
  onFocus: (node?: string) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const pages = useQuery(pagesQueryOptions(projectId, partId));
  const name = pages.data?.find((page) => page.id === pageId)?.name ?? 'Page';
  const paneZoom = useProjectSession(projectId, 'paneZoom')?.[zoomId];

  return (
    <CanvasViewport
      label={`${zone} canvas`}
      // Each pane zooms on its own, even when both show this page.
      zoom={paneZoom}
      onZoom={(next) => updatePaneZoom(projectId, zoomId, next)}
    >
      <CompanionBoard
        partId={partId}
        pageId={pageId}
        name={name}
        showTitle={false}
        editable={editable}
        // The same page focused beside it is read-only here, so one click
        // focuses this copy.
        focusOnClick={!editable}
        onFocus={onFocus}
      />
    </CanvasViewport>
  );
}

/**
 * A variable's query beside a page: its SQL as applied, until one click
 * opens its editor.
 */
function VariablePane({
  variableId,
  onFocus,
}: {
  variableId: string;
  onFocus: () => void;
}) {
  const draft = useVariableDraft(variableId);

  return (
    <Button
      type='button'
      variant='ghost'
      aria-label={`Edit the query of ${draft.variable?.name ?? 'the variable'}`}
      className='flex h-full w-full cursor-pointer flex-col items-start gap-2 overflow-auto rounded-none p-4 text-left font-normal whitespace-normal'
      onClick={onFocus}
    >
      <span className='text-sm font-semibold'>
        {draft.variable?.name ?? 'Variable'}
      </span>
      <code className='text-xs whitespace-pre-wrap text-muted-foreground'>
        {draft.applied}
      </code>
    </Button>
  );
}

/** The theme beside a page: its preview, until one click opens the editor. */
function ThemePane({ onFocus }: { onFocus: () => void }) {
  const { theme, scheme } = useCanvasTheme();

  return (
    <Button
      type='button'
      variant='ghost'
      aria-label='Edit the theme'
      className='block h-full w-full cursor-pointer overflow-auto rounded-none p-4 text-left font-normal whitespace-normal'
      onClick={onFocus}
    >
      {theme && <ThemePreview theme={theme} scheme={scheme} />}
    </Button>
  );
}

/** Lets an empty zone open the theme or any of the project's pages or releases. */
function PaneChooser({
  onChoose,
}: {
  onChoose: (resource: PaneResource) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);
  const apps =
    project?.parts.filter((part) => isOpenApp(project.parts, part.id)) ?? [];
  const pages = useQueries({
    queries: apps.map((app) => pagesQueryOptions(projectId, app.id)),
  });

  return (
    <section
      aria-label='Choose a split pane'
      className='h-full min-h-0 space-y-5 overflow-auto bg-muted/20 p-4'
    >
      <div>
        <h2 className='text-sm font-semibold'>Open in this pane</h2>
        <p className='text-xs text-muted-foreground'>
          Choose the theme, a page or an app's releases.
        </p>
      </div>
      <Button
        type='button'
        variant='outline'
        size='sm'
        aria-label='Open Theme in split view'
        className='cursor-pointer justify-start'
        onClick={() => onChoose({ kind: 'theme' })}
      >
        <Palette />
        Theme
      </Button>
      {apps.map((app, index) => {
        const Icon = partDetails[app.kind].icon;
        // Page names repeat across apps, so the app names them apart.
        const of = apps.length > 1 ? ` of ${app.name}` : '';

        return (
          <section
            key={app.id}
            aria-labelledby={`split-app-${app.id}`}
            className='space-y-2'
          >
            <h3
              id={`split-app-${app.id}`}
              className='flex items-center gap-2 text-xs font-medium text-muted-foreground'
            >
              <Icon className='size-3.5' />
              {app.name}
            </h3>
            <div className='grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2'>
              {pages[index]?.data?.map((page) => (
                <Button
                  type='button'
                  key={page.id}
                  variant='outline'
                  size='sm'
                  aria-label={`Open ${page.name}${of} in split view`}
                  className='cursor-pointer justify-start'
                  onClick={() =>
                    onChoose({ kind: 'page', part: app.id, page: page.id })
                  }
                >
                  <Icon />
                  <span className='truncate'>{page.name}</span>
                </Button>
              ))}
              {/* Only web apps publish releases. */}
              {app.kind === 'web' && (
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  aria-label={`Open Releases${of} in split view`}
                  className='cursor-pointer justify-start'
                  onClick={() => onChoose({ kind: 'releases', part: app.id })}
                >
                  <History />
                  Releases
                </Button>
              )}
            </div>
          </section>
        );
      })}
    </section>
  );
}
