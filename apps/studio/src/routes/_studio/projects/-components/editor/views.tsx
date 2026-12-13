import { useHotkey } from '@tanstack/react-hotkeys';
import { useQuery } from '@tanstack/react-query';
import type { PageNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  RadioGroup,
  RadioGroupItem,
} from '@texivora/ui/components/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Columns2, File, Grid2X2, Maximize, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { StudioHeaderSlot } from '../../../-components/shell/header';
import { hasOpenDialog, studioKeys } from '../../../-utils/keybindings';
import { pagesQueryOptions } from '../../-utils/pages';
import { CanvasViewport } from './canvas/viewport';
import { CompanionBoard } from './companion';
import { OverviewCanvas } from './overview';
import { PageChooser } from './page-chooser';
import { PaneHeader, PaneSelectTrigger } from './pane-header';
import { Shortcut } from './shortcut';
import { ToolButton } from './tool-button';

export function EditorViews({
  projectId,
  partId,
  pageId,
  mode,
  openPages,
  zoom,
  sideZoom,
  focusedPane,
  onMode,
  onPages,
  onZoom,
  onFocusPage,
  children,
  tool,
}: {
  projectId: string;
  partId: string;
  pageId: string;
  mode: 'page' | 'overview' | 'split';
  openPages: string[];
  zoom?: number | undefined;
  sideZoom?: number | undefined;
  focusedPane: 'left' | 'right';
  onMode: (mode: 'page' | 'overview' | 'split', companion?: string) => void;
  onPages: (pages: string[]) => void;
  onZoom: (zoom: number | undefined, pane?: 'left' | 'right') => void;
  onFocusPage: (
    id: string,
    pane: 'left' | 'right',
    node?: string,
    mode?: 'page' | 'overview' | 'split',
  ) => void;
  tool: 'select' | PageNode['type'];
  children: ReactNode;
}) {
  const pages = useQuery(pagesQueryOptions(projectId, partId));
  const others = (pages.data ?? []).filter((page) => page.id !== pageId);
  const split = mode === 'split';
  const companion =
    pages.data?.find((page) => page.id === openPages[0]) ??
    (others.length === 1
      ? others[0]
      : pages.data?.length === 1
        ? pages.data[0]
        : undefined);
  const options = [
    {
      value: 'page' as const,
      label: 'Page',
      icon: File,
      hotkey: studioKeys.pageView,
    },
    {
      value: 'overview' as const,
      label: 'Overview',
      icon: Grid2X2,
      hotkey: studioKeys.overviewView,
    },
    {
      value: 'split' as const,
      label: 'Split view',
      icon: Columns2,
      hotkey: studioKeys.splitView,
    },
  ];
  const zoomPane = split ? focusedPane : 'left';
  const activeZoom = zoomPane === 'right' ? sideZoom : zoom;
  const levels = [
    ...new Set([
      0.1,
      0.25,
      0.5,
      0.75,
      1,
      1.5,
      2,
      ...(activeZoom ? [activeZoom] : []),
    ]),
  ].sort((a, b) => a - b);

  function changeZoom(factor: number) {
    if (!hasOpenDialog()) {
      const viewport =
        window.document.querySelector<HTMLElement>(
          `[aria-label="${zoomPane === 'right' ? 'Right' : 'Left'} canvas"]`,
        ) ??
        window.document.querySelector<HTMLElement>('[data-canvas-viewport]');
      const current = activeZoom ?? Number(viewport?.dataset.zoom ?? 1);
      onZoom(
        Math.max(
          0.05,
          Math.min(4, Math.round(current * factor * 10000) / 10000),
        ),
        zoomPane,
      );
    }
  }

  function choose(next: 'page' | 'overview' | 'split') {
    if (next === 'split' && !pages.data?.length) {
      return;
    }

    onMode(
      next,
      others.length === 1
        ? others[0]?.id
        : pages.data?.length === 1
          ? pageId
          : undefined,
    );
  }

  function chooseByKey(next: 'page' | 'overview' | 'split') {
    if (!hasOpenDialog() && next !== mode) {
      choose(next);
    }
  }

  const viewKeyOptions = { ignoreInputs: false, preventDefault: true };

  useHotkey(studioKeys.pageView, () => chooseByKey('page'), viewKeyOptions);
  useHotkey(
    studioKeys.overviewView,
    () => chooseByKey('overview'),
    viewKeyOptions,
  );
  useHotkey(studioKeys.splitView, () => chooseByKey('split'), viewKeyOptions);
  useHotkey(studioKeys.zoomIn, () => changeZoom(1.2), {
    ignoreInputs: false,
    preventDefault: true,
  });
  useHotkey('Mod+Shift+=', () => changeZoom(1.2), {
    ignoreInputs: false,
    preventDefault: true,
  });
  useHotkey(studioKeys.zoomOut, () => changeZoom(1 / 1.2), {
    ignoreInputs: false,
    preventDefault: true,
  });

  function active(pane: 'left' | 'right') {
    return (
      <div className='flex min-h-0 min-w-0 flex-1 flex-col'>
        {split && (
          <PaneHeader>
            <Select
              value={pageId}
              onValueChange={(id) => onFocusPage(id, pane)}
            >
              <PaneSelectTrigger
                aria-label={`${pane === 'left' ? 'Left' : 'Right'} pane page`}
              >
                <SelectValue />
              </PaneSelectTrigger>
              <SelectContent>
                {pages.data?.map((page) => (
                  <SelectItem key={page.id} value={page.id}>
                    {page.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <ToolButton
              aria-label={`Fit ${pane} page`}
              onClick={() => onZoom(undefined, pane)}
            >
              <Maximize />
            </ToolButton>
            <ToolButton
              aria-label={`Close ${pane} pane`}
              onClick={() =>
                companion && companion.id !== pageId
                  ? onFocusPage(companion.id, 'left', undefined, 'page')
                  : onMode('page')
              }
            >
              <X />
            </ToolButton>
          </PaneHeader>
        )}
        <CanvasViewport
          label={`${pane === 'left' ? 'Left' : 'Right'} canvas`}
          zoom={pane === 'left' ? zoom : sideZoom}
          onZoom={(value) => onZoom(value, pane)}
        >
          <div
            onPointerDownCapture={() => {
              if (split && focusedPane !== pane && companion?.id === pageId) {
                onFocusPage(pageId, pane);
              }
            }}
          >
            {children}
          </div>
        </CanvasViewport>
      </div>
    );
  }

  function secondary(pane: 'left' | 'right') {
    if (!companion) {
      return (
        <PageChooser
          projectId={projectId}
          partId={partId}
          pages={pages.data ?? []}
          onChoose={(id) => onPages([id])}
        />
      );
    }

    return (
      <div className='flex min-h-0 min-w-0 flex-1 flex-col'>
        <PaneHeader>
          <Select value={companion.id} onValueChange={(id) => onPages([id])}>
            <PaneSelectTrigger
              aria-label={`${pane === 'left' ? 'Left' : 'Right'} pane page`}
            >
              <SelectValue />
            </PaneSelectTrigger>
            <SelectContent>
              {pages.data?.map((page) => (
                <SelectItem key={page.id} value={page.id}>
                  {page.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ToolButton
            aria-label={`Fit ${pane} page`}
            onClick={() => onZoom(undefined, pane)}
          >
            <Maximize />
          </ToolButton>
          <ToolButton
            aria-label={`Close ${pane} pane`}
            onClick={() => onMode('page')}
          >
            <X />
          </ToolButton>
        </PaneHeader>
        <CanvasViewport
          label={`${pane === 'left' ? 'Left' : 'Right'} canvas`}
          zoom={pane === 'left' ? zoom : sideZoom}
          onZoom={(value) => onZoom(value, pane)}
        >
          {companion.id === pageId ? (
            <div
              onPointerDownCapture={() => {
                if (focusedPane !== pane) {
                  onFocusPage(pageId, pane);
                }
              }}
            >
              {children}
            </div>
          ) : (
            <CompanionBoard
              projectId={projectId}
              partId={partId}
              pageId={companion.id}
              name={companion.name}
              showTitle={false}
              onFocus={(node) => onFocusPage(companion.id, pane, node)}
              tool={tool}
              editable
            />
          )}
        </CanvasViewport>
      </div>
    );
  }

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <StudioHeaderSlot name='views'>
        <div className='flex items-center gap-1'>
          <RadioGroup
            aria-label='Canvas view'
            value={split ? 'split' : mode === 'overview' ? 'overview' : 'page'}
            className='flex-nowrap gap-0.5 rounded-lg bg-muted p-0.5'
            onValueChange={(value) => {
              const option = options.find((option) => option.value === value);

              if (option) {
                choose(option.value);
              }
            }}
          >
            {options.map(({ value, label, icon: Icon, hotkey }) => (
              <Tooltip key={value}>
                <TooltipTrigger asChild>
                  <RadioGroupItem
                    key={value}
                    value={value}
                    disabled={value === 'split' && !pages.data?.length}
                    aria-label={label}
                    title={label}
                    className='flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 aria-checked:bg-background aria-checked:text-foreground aria-checked:shadow-sm'
                  >
                    <Icon className='size-3.5' />
                  </RadioGroupItem>
                </TooltipTrigger>
                <TooltipContent className='flex items-center gap-2'>
                  {label}
                  <Shortcut hotkey={hotkey} />
                </TooltipContent>
              </Tooltip>
            ))}
          </RadioGroup>
          <Select
            value={activeZoom === undefined ? 'fit' : String(activeZoom)}
            onValueChange={(value) =>
              onZoom(value === 'fit' ? undefined : Number(value), zoomPane)
            }
          >
            <SelectTrigger
              aria-label='Canvas zoom'
              className='ml-auto hidden h-7 w-24 cursor-pointer border-0 text-xs shadow-none md:flex'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='fit'>Zoom to fit</SelectItem>
              {levels.map((level) => (
                <SelectItem key={level} value={String(level)}>
                  {Math.round(level * 100)}%
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </StudioHeaderSlot>
      {split ? (
        <div
          role='group'
          aria-label='Split canvas panes'
          className='grid min-h-0 flex-1 grid-cols-2 divide-x'
        >
          <div className='flex min-h-0 min-w-0 flex-col'>
            {focusedPane === 'left' ? active('left') : secondary('left')}
          </div>
          <div className='flex min-h-0 min-w-0 flex-col'>
            {focusedPane === 'right' ? active('right') : secondary('right')}
          </div>
        </div>
      ) : mode === 'overview' ? (
        <CanvasViewport
          label='Overview canvas'
          zoom={zoom}
          onZoom={onZoom}
          centered={false}
        >
          {pages.data && (
            <OverviewCanvas
              projectId={projectId}
              partId={partId}
              pageId={pageId}
              pages={pages.data}
              onFocus={(id, node) => onFocusPage(id, 'left', node)}
              tool={tool}
            >
              {children}
            </OverviewCanvas>
          )}
        </CanvasViewport>
      ) : (
        active('left')
      )}
    </div>
  );
}
