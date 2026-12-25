import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { roleAllows } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { Input } from '@texivora/ui/components/input';
import {
  Columns2,
  ImageIcon,
  Palette,
  Plus,
  Puzzle,
  SquareArrowOutUpRight,
} from 'lucide-react';
import type { listProjects } from '../../../../server/functions';
import { ApplicationIcon } from '../../-components/projects/icon';
import { NewTabLink } from '../../-components/tabs/new-tab-link';
import { DraftLinks } from './drafts/links';
import {
  ExplorerGroup,
  ExplorerGroupContent,
  ExplorerGroupHeading,
  ExplorerGroupTrigger,
  ExplorerProjectContext,
  ExplorerSearchContext,
} from './explorer';
import { AppResources } from './parts/app-resources';
import { PartTree } from './parts/tree';
import { SplitLink } from './split/split-link';

const studioRoute = getRouteApi('/_studio');

export function ProjectTools({
  project,
  preview = false,
}: {
  project: Awaited<ReturnType<typeof listProjects>>[number];
  preview?: boolean;
}) {
  // Designers work on pages; only owners change the project's parts.
  const canDesign = roleAllows(project.role, 'design');
  const canManage = roleAllows(project.role, 'manage');
  const { explorer } = studioRoute.useSearch();
  const navigate = useNavigate();
  const query = explorer?.[project.id] ?? '';

  return (
    <ExplorerProjectContext value={project.id}>
      <ExplorerSearchContext value={query}>
        <div className='flex h-full min-h-0 flex-col'>
          <div className='mb-4 flex h-10 items-center gap-2'>
            <ApplicationIcon
              name={project.name}
              url={project.icon.url}
              monogramColor={project.icon.monogramColor}
              className='size-7'
            />
            <h1 className='min-w-0 truncate text-sm font-semibold'>
              {project.name}
            </h1>
          </div>
          <Input
            aria-label='Search project explorer'
            placeholder='Search resources…'
            value={query}
            onChange={(event) => {
              const value = event.target.value;
              void navigate({
                to: '.',
                search: (previous) => {
                  const entries = { ...previous.explorer };

                  if (value) {
                    entries[project.id] = value;
                  } else {
                    delete entries[project.id];
                  }

                  return {
                    ...previous,
                    explorer: Object.keys(entries).length ? entries : undefined,
                  };
                },
              });
            }}
            className='mb-3 h-8 shrink-0'
          />
          <div className='min-h-0 flex-1 overflow-y-auto'>
            <PartTree
              project={project}
              open={canDesign}
              manage={canManage && !preview}
            >
              {(part) => (
                <AppResources project={project} app={part} preview={preview} />
              )}
            </PartTree>
            {canManage && !preview && <DraftLinks projectId={project.id} />}
            <ExplorerGroup groupId='resources'>
              <ExplorerGroupHeading>
                <ExplorerGroupTrigger>Resources</ExplorerGroupTrigger>
              </ExplorerGroupHeading>
              <ExplorerGroupContent>
                {!preview &&
                  (!query ||
                    'theme'.includes(query.trim().toLocaleLowerCase())) && (
                    <ContextMenu>
                      <ContextMenuTrigger asChild>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='mb-3 w-full justify-start'
                          asChild
                        >
                          <Link
                            to='/projects/$projectId/theme'
                            params={{ projectId: project.id }}
                            activeProps={{ className: 'bg-accent' }}
                          >
                            <Palette className='size-4' />
                            Theme
                          </Link>
                        </Button>
                      </ContextMenuTrigger>
                      <ContextMenuContent>
                        <ContextMenuItem asChild className='cursor-pointer'>
                          <NewTabLink href={`/projects/${project.id}/theme`}>
                            <SquareArrowOutUpRight />
                            Open in new tab
                          </NewTabLink>
                        </ContextMenuItem>
                        <ContextMenuItem asChild className='cursor-pointer'>
                          <SplitLink
                            projectId={project.id}
                            pane={{ kind: 'theme' }}
                          >
                            <Columns2 />
                            Open in split view
                          </SplitLink>
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  )}
                {!preview &&
                  (!query ||
                    'assets'.includes(query.trim().toLocaleLowerCase())) && (
                    <ContextMenu>
                      <ContextMenuTrigger asChild>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='mb-3 w-full justify-start'
                          asChild
                        >
                          <Link
                            to='/projects/$projectId/assets'
                            params={{ projectId: project.id }}
                            activeProps={{ className: 'bg-accent' }}
                          >
                            <ImageIcon className='size-4' />
                            Assets
                          </Link>
                        </Button>
                      </ContextMenuTrigger>
                      <ContextMenuContent>
                        <ContextMenuItem asChild className='cursor-pointer'>
                          <NewTabLink href={`/projects/${project.id}/assets`}>
                            <SquareArrowOutUpRight />
                            Open in new tab
                          </NewTabLink>
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  )}
                {!preview &&
                  (!query ||
                    'plugins'.includes(query.trim().toLocaleLowerCase())) && (
                    <ContextMenu>
                      <ContextMenuTrigger asChild>
                        <Button
                          variant='ghost'
                          size='sm'
                          className='mb-3 w-full justify-start'
                          asChild
                        >
                          <Link
                            to='/projects/$projectId/plugins'
                            params={{ projectId: project.id }}
                            activeProps={{ className: 'bg-accent' }}
                          >
                            <Puzzle className='size-4' />
                            Plugins
                          </Link>
                        </Button>
                      </ContextMenuTrigger>
                      <ContextMenuContent>
                        <ContextMenuItem asChild className='cursor-pointer'>
                          <NewTabLink href={`/projects/${project.id}/plugins`}>
                            <SquareArrowOutUpRight />
                            Open in new tab
                          </NewTabLink>
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  )}
              </ExplorerGroupContent>
            </ExplorerGroup>
          </div>
          {canManage && !preview && (
            <Button
              variant='ghost'
              size='sm'
              className='mt-3 w-full shrink-0 justify-start border-t text-muted-foreground'
              asChild
            >
              <Link
                to='.'
                search={(previous) => ({ ...previous, panel: 'add-part' })}
              >
                <Plus className='size-4' />
                Add to project
              </Link>
            </Button>
          )}
        </div>
      </ExplorerSearchContext>
    </ExplorerProjectContext>
  );
}
