import { Link } from '@tanstack/react-router';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@texivora/ui/components/hover-card';
import { cn } from '@texivora/ui/lib/utils';
import { Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { draftKeys } from '../../-utils/studio-session';
import {
  discardAutosave,
  flushAutosave,
} from '../../projects/-components/editor/autosave';
import { type ResourceLabel, useResourceLabels } from './label';
import { tabProject } from './location';
import { type StudioTab, useStudioTabs } from './state';

export function StudioTabs() {
  const tabs = useStudioTabs();
  const [closingAll, setClosingAll] = useState(false);
  const [closing, setClosing] = useState<StudioTab | null>(null);
  const labels = useResourceLabels(tabs.tabs.map((tab) => tab.href));
  const nameCounts = new Map<string, number>();
  const [previewWarm, setPreviewWarm] = useState(false);
  const cooling = useRef<ReturnType<typeof setTimeout>>(undefined);

  for (const label of labels) {
    nameCounts.set(label.name, (nameCounts.get(label.name) ?? 0) + 1);
  }

  // Once a preview has shown, moving to the next tab shows its preview at
  // once, until the pointer has left the tabs for a moment.
  function setPreviewOpen(open: boolean) {
    clearTimeout(cooling.current);

    if (open) {
      setPreviewWarm(true);
    } else {
      cooling.current = setTimeout(() => setPreviewWarm(false), 300);
    }
  }

  useEffect(() => () => clearTimeout(cooling.current), []);

  function hasDrafts(tab: StudioTab) {
    const projectId = tabProject(tab.href);

    return !!projectId && tabs.hasDrafts(projectId);
  }

  async function close(tab: StudioTab) {
    const projectId = tabProject(tab.href);
    await flushAutosave();

    // Drafts are only lost with the project's last tab.
    if (
      projectId &&
      tabs.isLastOfProject(tab.id) &&
      // Read now, because autosave may just have saved the drafts.
      draftKeys().some((key) => key.startsWith(`${projectId}/`))
    ) {
      setClosing(tab);
    } else {
      await tabs.close(tab.id);
    }
  }

  async function closeAll() {
    await flushAutosave();

    if (draftKeys().length > 0) {
      setClosingAll(true);
    } else {
      await tabs.closeAll();
    }
  }

  if (!tabs.tabs.length) {
    return null;
  }

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            role='tablist'
            aria-label='Studio tabs'
            onKeyDown={(event) => {
              if (
                !(event.target instanceof HTMLElement) ||
                event.target.getAttribute('role') !== 'tab'
              ) {
                return;
              }

              const current = tabs.tabs.findIndex(
                (tab) => tab.id === tabs.currentId,
              );
              const index =
                event.key === 'ArrowRight'
                  ? (current + 1) % tabs.tabs.length
                  : event.key === 'ArrowLeft'
                    ? (current + tabs.tabs.length - 1) % tabs.tabs.length
                    : event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? tabs.tabs.length - 1
                        : undefined;

              const tab = index === undefined ? undefined : tabs.tabs[index];

              if (index !== undefined && tab) {
                event.preventDefault();
                event.currentTarget
                  .querySelectorAll<HTMLElement>('[role="tab"]')
                  [index]?.focus();
                void tabs.select(tab.id);
              }
            }}
            className='flex h-11 min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1'
          >
            {tabs.tabs.map((tab, index) => {
              const label = labels[index];

              return (
                label && (
                  <StudioTabItem
                    key={tab.id}
                    tab={tab}
                    label={label}
                    showProject={(nameCounts.get(label.name) ?? 0) > 1}
                    previewWarm={previewWarm}
                    onPreviewChange={setPreviewOpen}
                    selected={tab.id === tabs.currentId}
                    dirty={hasDrafts(tab)}
                    onSelect={() => void tabs.select(tab.id)}
                    onClose={() => void close(tab)}
                  />
                )
              );
            })}
            <Button
              type='button'
              size='icon-xs'
              variant='ghost'
              aria-label='New Studio tab'
              className='shrink-0 cursor-pointer'
              onClick={() => tabs.setCommandOpen(true, 'new')}
            >
              <Plus />
            </Button>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem onSelect={() => void closeAll()}>
            Close all tabs
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      <AlertDialog
        open={!!closing || closingAll}
        onOpenChange={(open) => {
          if (!open) {
            setClosing(null);
            setClosingAll(false);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Discard unsaved changes and close tab?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {closingAll
                ? 'Unsaved page drafts in every project will be discarded.'
                : 'This is the last tab open on this project, so its unsaved page drafts will be discarded.'}{' '}
              Saved pages stay unchanged.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className='cursor-pointer'>
              Keep tab
            </AlertDialogCancel>
            <AlertDialogAction
              className='cursor-pointer'
              onClick={() => {
                if (closingAll) {
                  void discardAutosave(() => tabs.closeAll());
                } else if (closing) {
                  void discardAutosave(() => tabs.close(closing.id));
                }

                setClosing(null);
                setClosingAll(false);
              }}
            >
              Discard and close
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** How long the pointer rests on a tab before its preview shows, as Chrome does. */
const previewDelay = 1500;

function StudioTabItem({
  tab,
  label,
  showProject,
  selected,
  dirty,
  previewWarm,
  onPreviewChange,
  onSelect,
  onClose,
}: {
  tab: StudioTab;
  label: ResourceLabel;
  /** Whether another open tab has the same name, so the project tells them apart. */
  showProject: boolean;
  selected: boolean;
  dirty: boolean;
  /** Whether a preview just showed, so the next one shows at once. */
  previewWarm: boolean;
  onPreviewChange: (open: boolean) => void;
  onSelect: () => void;
  onClose: () => void;
}) {
  const { name, context, icon } = label;
  const shown = showProject ? label.label : name;

  return (
    <div
      onAuxClick={(event) => {
        if (event.button === 1) {
          event.preventDefault();
          onClose();
        }
      }}
      onMouseDown={(event) => {
        if (event.button === 1) {
          event.preventDefault();
        }
      }}
      className={cn(
        'group flex h-8 max-w-64 shrink-0 items-center rounded-md border border-transparent',
        selected && 'border-border bg-muted',
      )}
    >
      <HoverCard
        openDelay={previewWarm ? 0 : previewDelay}
        closeDelay={0}
        onOpenChange={onPreviewChange}
      >
        <HoverCardTrigger asChild>
          <Link
            to={tab.href}
            role='tab'
            id={`studio-tab-${tab.id}`}
            aria-controls='studio-tab-panel'
            tabIndex={selected ? 0 : -1}
            aria-selected={selected}
            className='flex min-w-0 cursor-pointer items-center gap-2 px-2 text-xs'
            onClick={(event) => {
              if (
                !event.metaKey &&
                !event.ctrlKey &&
                !event.shiftKey &&
                event.button === 0
              ) {
                event.preventDefault();
                onSelect();
              }
            }}
          >
            {icon}
            <span className='truncate'>{name}</span>
            {showProject && context && (
              <span className='max-w-28 truncate text-[10px] text-muted-foreground'>
                <span className='sr-only'> · </span>
                {context}
              </span>
            )}
            {dirty && (
              <span
                aria-label='Unsaved changes'
                className='size-1.5 shrink-0 rounded-full bg-primary'
              />
            )}
          </Link>
        </HoverCardTrigger>
        <HoverCardContent
          side='bottom'
          align='start'
          sideOffset={6}
          aria-label={`${shown} preview`}
          className='w-64 space-y-1 p-3 text-xs'
        >
          <p className='flex min-w-0 items-center gap-2 font-medium'>
            {icon}
            <span className='truncate'>{name}</span>
          </p>
          {label.description && (
            <p className='text-muted-foreground'>{label.description}</p>
          )}
          {context && (
            <p
              data-slot='tab-preview-project'
              className='flex min-w-0 items-center gap-2 text-muted-foreground'
            >
              {label.projectIcon}
              <span className='truncate'>
                {label.workspace ? `${context} · ${label.workspace}` : context}
              </span>
            </p>
          )}
          {!context && label.workspace && label.workspace !== name && (
            <p className='truncate text-muted-foreground'>{label.workspace}</p>
          )}
          {dirty && <p className='text-primary'>Unsaved changes</p>}
        </HoverCardContent>
      </HoverCard>
      <Button
        type='button'
        size='icon-xs'
        variant='ghost'
        aria-label={`Close ${shown} tab`}
        className='mr-0.5 size-5 cursor-pointer'
        onClick={onClose}
      >
        <X className='size-3' />
      </Button>
    </div>
  );
}
