import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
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
import { Bell } from 'lucide-react';
import { useWorkspace } from '../../-hooks/workspace';
import { useNotifications } from '../../-utils/notifications';

const studioRoute = getRouteApi('/_studio');

export function Notifications() {
  const { user, workspaces } = useWorkspace();
  const notifications = useNotifications().filter(
    (item) => item.actorId === user.id,
  );
  const { notificationWorkspace } = studioRoute.useSearch();
  const navigate = useNavigate();
  const workspace = notificationWorkspace ?? 'all';
  const multiple = (workspaces.data?.length ?? 0) > 1;
  const shown = notifications.filter(
    (item) =>
      !multiple || workspace === 'all' || item.workspaceId === workspace,
  );
  const running = notifications.filter((item) =>
    ['queued', 'running'].includes(item.status),
  ).length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='icon-sm'
          aria-label={
            running ? `Notifications, ${running} running` : 'Notifications'
          }
          className='relative shrink-0'
        >
          <Bell />
          {running > 0 && (
            <span className='absolute top-0 right-0 size-2 rounded-full bg-primary' />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='end'
        className='w-96 max-w-[calc(100vw-2rem)] gap-3'
      >
        <PopoverTitle>Notifications</PopoverTitle>
        {multiple && (
          <Select
            value={workspace}
            onValueChange={(value) =>
              void navigate({
                to: '.',
                search: (previous) => ({
                  ...previous,
                  notificationWorkspace: value === 'all' ? undefined : value,
                }),
              })
            }
          >
            <SelectTrigger
              aria-label='Filter notifications by workspace'
              className='w-full'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>All workspaces</SelectItem>
              {workspaces.data?.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <ul className='max-h-96 space-y-3 overflow-y-auto'>
          {shown.map((item) => {
            const done = item.items.filter(
              (status) => status === 'added',
            ).length;

            return (
              <li
                key={item.id}
                className='grid gap-2 rounded-md border p-3 text-xs'
              >
                <div className='flex justify-between gap-2'>
                  <span className='font-semibold'>Adding sample data</span>
                  <span>
                    {['queued', 'running'].includes(item.status)
                      ? 'In progress'
                      : item.status === 'completed'
                        ? 'Completed'
                        : 'Failed'}
                  </span>
                </div>
                <p className='text-muted-foreground'>
                  {multiple
                    ? `${item.workspace} / ${item.project}`
                    : item.project}{' '}
                  / {item.collection}
                </p>
                <progress
                  aria-label={`Sample data for ${item.collection}`}
                  value={done}
                  max={item.items.length}
                  className='h-2 w-full'
                />
                <p>
                  {done} added · {item.items.length - done} left
                </p>
                {item.message && (
                  <p className='text-destructive'>{item.message}</p>
                )}
                <details>
                  <summary className='cursor-pointer'>Item statuses</summary>
                  <ol className='mt-2 max-h-32 overflow-y-auto'>
                    {item.items.map((status, index) => (
                      <li key={index}>
                        Item {index + 1}: {status}
                      </li>
                    ))}
                  </ol>
                </details>
                <Link
                  to='/projects/$projectId/data/$collectionId'
                  params={{
                    projectId: item.projectId,
                    collectionId: item.collectionId,
                  }}
                  search={{ env: 'development' }}
                >
                  Open collection
                </Link>
              </li>
            );
          })}
        </ul>
        {shown.length === 0 && (
          <p className='py-6 text-center text-sm text-muted-foreground'>
            No notifications yet.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
