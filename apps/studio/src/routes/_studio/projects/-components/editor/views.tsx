import { useHotkey } from '@tanstack/react-hotkeys';
import { useQuery } from '@tanstack/react-query';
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
import { Columns2, File, Grid2X2, Maximize } from 'lucide-react';
import type { ReactNode } from 'react';
import { StudioHeaderSlot } from '../../../-components/shell/header';
import { hasOpenDialog, studioKeys } from '../../../-utils/keybindings';
import { pagesQueryOptions } from '../../-utils/pages';
import { CanvasViewport } from './canvas/viewport';
import { CompanionBoard } from './companion';
import { OverviewCanvas } from './overview';
import { PageChooser } from './page-chooser';

export function EditorViews({
  projectId,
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
}: {
  projectId: string;
  pageId: string;
  mode: 'page' | 'overview' | 'split';
  openPages: string[];
  zoom?: number | undefined;
  sideZoom?: number | undefined;
  focusedPane: 'left' | 'right';
  onMode: (mode: 'page' | 'overview' | 'split', companion?: string) => void;
  onPages: (pages: string[]) => void;
  onZoom: (zoom: number | undefined, pane?: 'left' | 'right') => void;
  onFocusPage: (id: string, pane: 'left' | 'right', node?: string) => void;
  children: ReactNode;
}) {
  const pages = useQuery(pagesQueryOptions(projectId));
  const others = (pages.data ?? []).filter((page) => page.id !== pageId);
  const split = mode === 'split' && others.length > 0;
  const companion =
    others.find((page) => page.id === openPages[0]) ??
    (others.length === 1 ? others[0] : undefined);
  const options = [
    { value: 'page' as const, label: 'Page', icon: File },
    { value: 'overview' as const, label: 'Overview', icon: Grid2X2 },
    { value: 'split' as const, label: 'Split view', icon: Columns2 },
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
          <div className='flex h-9 shrink-0 items-center gap-2 border-b px-3 text-xs'>
            <span className='truncate'>
              {pages.data?.find((page) => page.id === pageId)?.name}
            </span>
            <span className='ml-auto text-[10px] text-muted-foreground'>
              Editing
            </span>
            <Button
              type='button'
              size='icon-xs'
              variant='ghost'
              aria-label={`Fit ${pane} page`}
              className='cursor-pointer'
              onClick={() => onZoom(undefined, pane)}
            >
              <Maximize />
            </Button>
          </div>
        )}
        <CanvasViewport
          label={`${pane === 'left' ? 'Left' : 'Right'} canvas`}
          zoom={pane === 'left' ? zoom : sideZoom}
          onZoom={(value) => onZoom(value, pane)}
        >
          {children}
        </CanvasViewport>
      </div>
    );
  }

  function secondary(pane: 'left' | 'right') {
    if (!companion) {
      return (
        <PageChooser
          projectId={projectId}
          pages={others}
          onChoose={(id) => onPages([id])}
        />
      );
    }

    return (
      <div className='flex min-h-0 min-w-0 flex-1 flex-col'>
        <div className='flex h-9 shrink-0 items-center border-b px-3 text-xs'>
          <span className='truncate'>{companion.name}</span>
          <Button
            type='button'
            size='xs'
            variant='ghost'
            className='ml-auto cursor-pointer'
            onClick={() => onFocusPage(companion.id, pane)}
          >
            Edit {companion.name}
          </Button>
          {others.length > 1 && (
            <Button
              type='button'
              size='xs'
              variant='ghost'
              className='ml-auto cursor-pointer'
              onClick={() => onPages([])}
            >
              Change page
            </Button>
          )}
          <Button
            type='button'
            size='icon-xs'
            variant='ghost'
            aria-label={`Fit ${pane} page`}
            title='Fit side page'
            className='ml-auto cursor-pointer'
            onClick={() => onZoom(undefined, pane)}
          >
            <Maximize />
          </Button>
        </div>
        <CanvasViewport
          label={`${pane === 'left' ? 'Left' : 'Right'} canvas`}
          zoom={pane === 'left' ? zoom : sideZoom}
          onZoom={(value) => onZoom(value, pane)}
        >
          <CompanionBoard
            projectId={projectId}
            pageId={companion.id}
            name={companion.name}
            showTitle={false}
            onFocus={(node) => onFocusPage(companion.id, pane, node)}
          />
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
            className='flex-nowrap gap-1'
            onValueChange={(value) => {
              const option = options.find((option) => option.value === value);

              if (option) {
                onMode(
                  option.value,
                  others.length === 1 ? others[0]?.id : undefined,
                );
              }
            }}
          >
            {options.map(({ value, label, icon: Icon }) => (
              <RadioGroupItem
                key={value}
                value={value}
                disabled={value === 'split' && others.length === 0}
                aria-label={label}
                title={label}
                className='flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-40 data-[state=checked]:bg-muted'
              >
                <Icon className='size-3.5' />
                <span className='hidden 2xl:inline'>{label}</span>
              </RadioGroupItem>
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
              pageId={pageId}
              pages={pages.data}
              onFocus={(id, node) => onFocusPage(id, 'left', node)}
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
