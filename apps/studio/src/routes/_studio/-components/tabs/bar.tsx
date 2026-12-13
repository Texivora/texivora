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
import { cn } from '@texivora/ui/lib/utils';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useResourceLabel } from './label';
import { tabProject } from './location';
import { type StudioTab, useStudioTabs } from './state';

export function StudioTabs() {
  const tabs = useStudioTabs();
  const [closingAll, setClosingAll] = useState(false);
  const [closing, setClosing] = useState<StudioTab | null>(null);

  function hasDrafts(tab: StudioTab) {
    const projectId = tabProject(tab.href);

    return !!projectId && tabs.hasDrafts(projectId);
  }

  function close(tab: StudioTab) {
    const projectId = tabProject(tab.href);

    // Drafts are only lost with the project's last tab.
    if (
      projectId &&
      tabs.isLastOfProject(tab.id) &&
      tabs.hasDrafts(projectId)
    ) {
      setClosing(tab);
    } else {
      void tabs.close(tab.id);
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
            {tabs.tabs.map((tab) => (
              <StudioTabItem
                key={tab.id}
                tab={tab}
                selected={tab.id === tabs.currentId}
                dirty={hasDrafts(tab)}
                onSelect={() => void tabs.select(tab.id)}
                onClose={() => close(tab)}
              />
            ))}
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
          <ContextMenuItem
            onSelect={() => {
              if (tabs.dirtyKeys.size) {
                setClosingAll(true);
              } else {
                void tabs.closeAll();
              }
            }}
          >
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
                  void tabs.closeAll();
                } else if (closing) {
                  void tabs.close(closing.id);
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

function StudioTabItem({
  tab,
  selected,
  dirty,
  onSelect,
  onClose,
}: {
  tab: StudioTab;
  selected: boolean;
  dirty: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const { name, context, label, icon } = useResourceLabel(tab.href);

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
        {context && (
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
      <Button
        type='button'
        size='icon-xs'
        variant='ghost'
        aria-label={`Close ${label} tab`}
        className='mr-0.5 size-5 cursor-pointer'
        onClick={onClose}
      >
        <X className='size-3' />
      </Button>
    </div>
  );
}
