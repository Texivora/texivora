import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { allowsActions, draftActions } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Plus } from 'lucide-react';
import type { listProjects } from '../../../../server/functions';
import { ApplicationIcon } from '../../-components/projects/icon';
import { DraftInbox } from './drafts/inbox';
import { ExplorerProjectContext, ExplorerSearchContext } from './explorer';
import { AppResources } from './parts/app-resources';
import { PartTree } from './parts/tree';
import { ResourcesMenu } from './resources-menu';

const studioRoute = getRouteApi('/_studio');

export function ProjectTools({
  project,
  preview = false,
}: {
  project: Awaited<ReturnType<typeof listProjects>>[number];
  preview?: boolean;
}) {
  // Designers work on pages; only owners change the project's parts.
  const canEditPages = allowsActions(project.actions, 'editor.editPages');
  const canManage = allowsActions(project.actions, 'workspace.manageProject');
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
            {!preview && <ResourcesMenu project={project} />}
          </div>
          <Input
            aria-label='Search project explorer'
            placeholder='Search this sidebar…'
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
          {allowsActions(project.actions, draftActions) && !preview && (
            <DraftInbox projectId={project.id} />
          )}
          <div className='min-h-0 flex-1 overflow-y-auto'>
            <PartTree
              project={project}
              open={canEditPages}
              manage={canManage && !preview}
            >
              {(part) => (
                <AppResources project={project} app={part} preview={preview} />
              )}
            </PartTree>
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
