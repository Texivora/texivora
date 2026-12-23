import { useHotkey } from '@tanstack/react-hotkeys';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { SizeClass } from '@texivora/kernel';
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
import { Columns2, File, Grid2X2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { StudioHeaderSlot } from '../../../-components/shell/header';
import { hasOpenDialog, studioKeys } from '../../../-utils/keybindings';
import type { CanvasTool } from '../../-utils/layers';
import { pagesQueryOptions } from '../../-utils/pages';
import { zoneName } from '../../-utils/split';
import { useSplit } from '../split/state';
import { CanvasViewport } from './canvas/viewport';
import { OverviewCanvas } from './overview';
import { PlaceholdersToggle } from './placeholders-toggle';
import { Shortcut } from './shortcut';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export function EditorViews({
  partId,
  pageId,
  mode,
  zoom,
  onMode,
  onZoom,
  onFocusPage,
  children,
  tool,
  previewSize,
}: {
  partId: string;
  pageId: string;
  mode: 'page' | 'overview' | 'split';
  zoom?: number | undefined;
  /** Shows the page alone, or in the overview. */
  onMode: (mode: 'page' | 'overview') => void;
  onZoom: (zoom: number | undefined) => void;
  onFocusPage: (id: string, node?: string) => void;
  tool: CanvasTool;
  /** Previews the page as published in this size class. */
  previewSize?: SizeClass | undefined;
  children: ReactNode;
}) {
  const { projectId } = projectRoute.useParams();
  const pages = useQuery(pagesQueryOptions(projectId, partId));
  const others = (pages.data ?? []).filter((page) => page.id !== pageId);
  // Split view belongs to the project tab, around this editor.
  const projectSplit = useSplit(projectId);
  const split = !!projectSplit.zones;
  // A default of split view opens a split around the page instead.
  const canvas = mode === 'split' ? 'page' : mode;
  const canvasLabel = projectSplit.zones
    ? `${zoneName(projectSplit.slot, projectSplit.zones.length)} canvas`
    : 'Left canvas';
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
  const activeZoom = zoom;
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
    if (!hasOpenDialog() && !(previewSize && canvas === 'page')) {
      const viewport =
        window.document.querySelector<HTMLElement>(
          `[aria-label="${canvasLabel}"]`,
        ) ??
        window.document.querySelector<HTMLElement>('[data-canvas-viewport]');
      const current = activeZoom ?? Number(viewport?.dataset.zoom ?? 1);
      onZoom(
        Math.max(
          0.05,
          Math.min(4, Math.round(current * factor * 10000) / 10000),
        ),
      );
    }
  }

  function choose(next: 'page' | 'overview' | 'split') {
    if (next !== 'split') {
      onMode(next);

      return;
    }

    if (!pages.data?.length) {
      return;
    }

    // A sole other page opens beside this one, and a sole page beside
    // itself; otherwise the new pane offers a choice.
    const companion =
      others.length === 1
        ? others[0]?.id
        : pages.data.length === 1
          ? pageId
          : undefined;
    void projectSplit.start(
      companion ? { kind: 'page', part: partId, page: companion } : null,
    );
  }

  const value = split ? 'split' : canvas;

  function chooseByKey(next: 'page' | 'overview' | 'split') {
    if (!hasOpenDialog() && next !== value) {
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

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <StudioHeaderSlot name='views'>
        <div className='flex items-center gap-1'>
          <RadioGroup
            aria-label='Canvas view'
            value={value}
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
          <PlaceholdersToggle />
          {/* A preview is always as large as the published page. */}
          {!(previewSize && canvas === 'page') && (
            <Select
              value={activeZoom === undefined ? 'fit' : String(activeZoom)}
              onValueChange={(value) =>
                onZoom(value === 'fit' ? undefined : Number(value))
              }
            >
              <SelectTrigger
                aria-label='Canvas zoom'
                className='ml-auto hidden h-7 w-16 cursor-pointer border-0 text-xs shadow-none @xl/studio-header:flex @3xl/studio-header:w-24'
              >
                <SelectValue>
                  {activeZoom === undefined
                    ? 'Fit'
                    : `${Math.round(activeZoom * 100)}%`}
                </SelectValue>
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
          )}
        </div>
      </StudioHeaderSlot>
      {canvas === 'overview' ? (
        <CanvasViewport
          label='Overview canvas'
          zoom={zoom}
          onZoom={onZoom}
          centered={false}
        >
          {pages.data && (
            <OverviewCanvas
              partId={partId}
              pageId={pageId}
              pages={pages.data}
              onFocus={(id, node) => onFocusPage(id, node)}
              tool={tool}
            >
              {children}
            </OverviewCanvas>
          )}
        </CanvasViewport>
      ) : (
        <CanvasViewport
          label={canvasLabel}
          zoom={zoom}
          onZoom={onZoom}
          previewSize={previewSize}
        >
          {children}
        </CanvasViewport>
      )}
    </div>
  );
}
