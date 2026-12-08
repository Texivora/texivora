import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from '@tanstack/react-router';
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
import { Folder, Layers, LayoutGrid, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { projectTypes } from '../../-utils/project-types';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../../-utils/queries';
import { WorkspaceAvatar } from '../navigation/workspace-avatar';
import { ApplicationIcon } from '../projects/icon';
import { tabIdentity } from './location';
import { type StudioTab, useStudioTabs } from './state';

export function StudioTabs() {
  const tabs = useStudioTabs();
  const pathname = useLocation({ select: (location) => location.pathname });
  const projects = useQuery(applicationQueryOptions());
  const workspaces = useQuery(workspaceQueryOptions());
  const [closingAll, setClosingAll] = useState(false);
  const [closing, setClosing] = useState<StudioTab | null>(null);

  function close(tab: StudioTab) {
    if (
      tab.projectId &&
      [...tabs.dirtyKeys].some((key) => key.startsWith(`${tab.projectId}/`))
    ) {
      setClosing(tab);
    } else {
      void tabs.close(tab.key);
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
                (tab) => tab.key === tabIdentity(pathname).key,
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

              if (index !== undefined && tabs.tabs[index]) {
                event.preventDefault();
                event.currentTarget
                  .querySelectorAll<HTMLElement>('[role="tab"]')
                  [index]?.focus();
                void tabs.navigate(tabs.tabs[index]!.href);
              }
            }}
            className='flex h-11 min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1'
          >
            {tabs.tabs.map((tab) => {
              const project = projects.data?.find(
                (item) => item.id === tab.projectId,
              );
              const workspace = workspaces.data?.find(
                (item) => item.id === (project?.workspaceId ?? tab.workspaceId),
              );
              const name =
                project?.name ??
                workspace?.name ??
                (tab.key === '/workspaces' ? 'Workspaces' : 'Projects');
              const Icon = project
                ? projectTypes[project.type].icon
                : workspace
                  ? Folder
                  : tab.key === '/workspaces'
                    ? Layers
                    : LayoutGrid;
              const dirty =
                tab.projectId &&
                [...tabs.dirtyKeys].some((key) =>
                  key.startsWith(`${tab.projectId}/`),
                );

              return (
                <div
                  key={tab.key}
                  onAuxClick={(event) => {
                    if (event.button === 1) {
                      event.preventDefault();
                      close(tab);
                    }
                  }}
                  onMouseDown={(event) => {
                    if (event.button === 1) {
                      event.preventDefault();
                    }
                  }}
                  className={cn(
                    'group flex h-8 max-w-64 shrink-0 items-center rounded-md border border-transparent',
                    tab.key === tabIdentity(pathname).key &&
                      'border-border bg-muted',
                  )}
                >
                  <Link
                    to={tab.href}
                    role='tab'
                    id={`studio-tab-${tab.key}`}
                    aria-controls='studio-tab-panel'
                    tabIndex={tab.key === tabIdentity(pathname).key ? 0 : -1}
                    aria-selected={tab.key === tabIdentity(pathname).key}
                    className='flex min-w-0 cursor-pointer items-center gap-2 px-2 text-xs'
                    onClick={(event) => {
                      if (
                        !event.metaKey &&
                        !event.ctrlKey &&
                        !event.shiftKey &&
                        event.button === 0
                      ) {
                        event.preventDefault();
                        void tabs.navigate(tab.href);
                      }
                    }}
                  >
                    {project ? (
                      <ApplicationIcon
                        name={project.name}
                        url={project.icon.url}
                        monogramColor={project.icon.monogramColor}
                        className='size-4 shrink-0 text-[8px]'
                      />
                    ) : workspace ? (
                      <WorkspaceAvatar
                        name={workspace.name}
                        imageUrl={workspace.imageUrl}
                        className='size-4 shrink-0 rounded'
                      />
                    ) : (
                      <Icon className='size-3.5 shrink-0' />
                    )}
                    <span className='truncate'>{name}</span>
                    {workspace && project && (
                      <span className='max-w-24 truncate text-[10px] text-muted-foreground'>
                        {workspace.name}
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
                    aria-label={`Close ${name} tab`}
                    className='mr-0.5 size-5 cursor-pointer'
                    onClick={() => close(tab)}
                  >
                    <X className='size-3' />
                  </Button>
                </div>
              );
            })}
            <Button
              type='button'
              size='icon-xs'
              variant='ghost'
              aria-label='New Studio tab'
              className='shrink-0 cursor-pointer'
              onClick={() => tabs.setCommandOpen(true)}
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
              Unsaved page drafts in this project will be discarded. Saved pages
              stay unchanged.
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
                } else if (closing?.projectId) {
                  tabs.discardProject(closing.projectId);
                  void tabs.close(closing.key);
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
