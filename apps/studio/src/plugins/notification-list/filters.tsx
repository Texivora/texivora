import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Heading } from '@texivora/base-ui-plugin';
import { Button } from '@texivora/button-ui-plugin';
import { Popover } from '@texivora/popover-ui-plugin';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { WorkspaceAvatar } from '../../routes/_studio/-components/navigation/workspace-avatar';
import { ApplicationIcon } from '../../routes/_studio/-components/projects/icon';
import { useWorkspace } from '../../routes/_studio/-hooks/workspace';

const route = getRouteApi('/_studio');

function FilterButton({
  isOpen,
  onPress,
}: {
  isOpen: boolean;
  onPress: () => unknown;
}) {
  const { notificationWorkspace, notificationProject } = route.useSearch();
  const count = Number(!!notificationWorkspace) + Number(!!notificationProject);

  return (
    <Button
      isIconOnly
      icon='filter'
      look={count > 0 ? 'secondary' : 'ghost'}
      size='small'
      label={
        count > 0 ? `Filter notifications, ${count} on` : 'Filter notifications'
      }
      isOpen={isOpen}
      onPress={onPress}
    >
      {count > 0 && (
        <span aria-hidden='true' className='text-[10px]'>
          {count}
        </span>
      )}
    </Button>
  );
}

export function NotificationFilters() {
  const { workspaces, applications } = useWorkspace();
  const { notificationWorkspace, notificationProject } = route.useSearch();
  const navigate = useNavigate();
  const projects = applications.data?.filter(
    (project) =>
      !notificationWorkspace || project.workspaceId === notificationWorkspace,
  );

  return (
    <Popover
      label='Filter notifications'
      align='end'
      trigger={FilterButton}
      css={{ root: 'width: 18rem; gap: 0.75rem;' }}
    >
      <Heading level='2' content='Filter notifications' />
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
      {(notificationWorkspace || notificationProject) && (
        <Button
          label='Reset filters'
          look='ghost'
          size='small'
          onPress={() =>
            void navigate({
              to: '.',
              search: (previous) => ({
                ...previous,
                notificationWorkspace: undefined,
                notificationProject: undefined,
              }),
            })
          }
        />
      )}
    </Popover>
  );
}
