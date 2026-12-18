import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Filter } from 'lucide-react';
import { useWorkspace } from '../../-hooks/workspace';
import { WorkspaceAvatar } from '../navigation/workspace-avatar';
import { ApplicationIcon } from '../projects/icon';

const route = getRouteApi('/_studio');

export function NotificationFilters() {
  const { workspaces, applications } = useWorkspace();
  const { notificationWorkspace, notificationProject } = route.useSearch();
  const navigate = useNavigate();
  const projects = applications.data?.filter(
    (project) =>
      !notificationWorkspace || project.workspaceId === notificationWorkspace,
  );
  const count = Number(!!notificationWorkspace) + Number(!!notificationProject);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant={count ? 'secondary' : 'ghost'}
          size='icon-sm'
          aria-label='Filter notifications'
        >
          <Filter />
          {count > 0 && <span className='text-[10px]'>{count}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align='end' className='w-72 gap-3'>
        <PopoverTitle>Filter notifications</PopoverTitle>
        {(workspaces.data?.length ?? 0) > 1 && (
          <div className='grid gap-1 text-xs'>
            <span>Workspace</span>
            <Select
              value={notificationWorkspace ?? 'all'}
              onValueChange={(value) =>
                void navigate({
                  to: '.',
                  search: (previous) => ({
                    ...previous,
                    notificationWorkspace: value === 'all' ? undefined : value,
                    notificationProject: undefined,
                  }),
                })
              }
            >
              <SelectTrigger aria-label='Filter notifications by workspace'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='all'>All workspaces</SelectItem>
                {workspaces.data?.map((workspace) => (
                  <SelectItem
                    key={workspace.id}
                    value={workspace.id}
                    aria-label={workspace.name}
                  >
                    <span aria-hidden='true'>
                      <WorkspaceAvatar
                        name={workspace.name}
                        imageUrl={workspace.imageUrl}
                        className='size-5 text-[9px]'
                      />
                    </span>
                    {workspace.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className='grid gap-1 text-xs'>
          <span>Project</span>
          <Select
            value={notificationProject ?? 'all'}
            onValueChange={(value) =>
              void navigate({
                to: '.',
                search: (previous) => ({
                  ...previous,
                  notificationProject: value === 'all' ? undefined : value,
                }),
              })
            }
          >
            <SelectTrigger aria-label='Filter notifications by project'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>All projects</SelectItem>
              {projects?.map((project) => (
                <SelectItem
                  key={project.id}
                  value={project.id}
                  aria-label={project.name}
                >
                  <ApplicationIcon
                    name={project.name}
                    url={project.icon.url}
                    monogramColor={project.icon.monogramColor}
                    className='size-5 text-[9px]'
                  />
                  {project.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {count > 0 && (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={() =>
              void navigate({
                to: '.',
                search: (previous) => ({
                  ...previous,
                  notificationWorkspace: undefined,
                  notificationProject: undefined,
                }),
              })
            }
          >
            Reset filters
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
