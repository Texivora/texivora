import { useQuery } from '@tanstack/react-query';
import { Link, useMatch, useParams, useRouter } from '@tanstack/react-router';
import type { BackendProps } from '@texivora/sidebar-plugin';
import { SidebarItem, SidebarNote } from '@texivora/sidebar-ui-plugin';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { Plus } from 'lucide-react';
import { collectionDragType } from '../../routes/_studio/projects/-components/editor/canvas/content-drop';
import { ExplorerGroup } from '../../routes/_studio/projects/-components/explorer';
import { usePermissionIn } from '../../routes/_studio/projects/-hooks/project-access';
import {
  collectionsQueryOptions,
  freshView,
} from '../../routes/_studio/projects/-utils/collections';

const names = ['w-20', 'w-28', 'w-16'];

/** The group of them in the sidebar. */
export function Collections({
  projectId,
  backendId,
  search,
}: Omit<BackendProps, 'location'>) {
  const canCreate = usePermissionIn(projectId, 'editor.editData');
  const data = useMatch({
    from: '/_studio/projects/$projectId/data',
    shouldThrow: false,
  });
  const env =
    data?.params.projectId === projectId ? data.search.env : undefined;
  const collections = useQuery(collectionsQueryOptions(projectId, backendId));
  const query = search.toLocaleLowerCase();
  const router = useRouter();
  const { collectionId } = useParams({ strict: false });
  const shown = collections.data?.filter((item) =>
    item.name.toLocaleLowerCase().includes(query),
  );

  return (
    <ExplorerGroup
      groupId={`${backendId}:collections`}
      label='Collections'
      actions={
        canCreate && (
          <Button variant='ghost' size='icon-xs' asChild>
            <Link
              aria-label='Add collection'
              to='/projects/$projectId/data'
              params={{ projectId }}
              search={{ env, fields: 'new' }}
            >
              <Plus />
            </Link>
          </Button>
        )
      }
    >
      {shown?.map((collection) => (
        // The canvas takes one that someone drags there.
        // biome-ignore lint/a11y/noStaticElementInteractions: the link inside is what someone uses.
        <div
          key={collection.id}
          className='flex'
          onDragStart={(event) => {
            if (canCreate) {
              event.dataTransfer.setData(collectionDragType, collection.id);
              event.dataTransfer.effectAllowed = 'copy';
            } else {
              event.preventDefault();
            }
          }}
        >
          <SidebarItem
            label={collection.name}
            icon='table'
            href={
              router.buildLocation({
                to: '/projects/$projectId/data/$collectionId',
                params: { projectId, collectionId: collection.id },
                search: { ...freshView, env },
              }).href
            }
            isActive={collection.id === collectionId}
          />
        </div>
      ))}
      {collections.isError && (
        <Button
          variant='ghost'
          size='sm'
          onClick={() => void collections.refetch()}
        >
          Retry collections
        </Button>
      )}
      {collections.isPending &&
        names.map((width) => (
          <div key={width} aria-hidden='true' className='flex'>
            <SidebarItem label='' icon='table' isDisabled>
              <Skeleton className={cn('h-3', width)} />
            </SidebarItem>
          </div>
        ))}
      {collections.isSuccess && shown?.length === 0 && (
        <SidebarNote
          content={query ? 'No matching collections.' : 'No collections yet.'}
        />
      )}
    </ExplorerGroup>
  );
}
