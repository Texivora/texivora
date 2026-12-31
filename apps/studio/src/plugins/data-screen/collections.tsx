import { useQuery } from '@tanstack/react-query';
import { Link, useMatch, useParams, useRouter } from '@tanstack/react-router';
import type { BackendProps, ContentProps } from '@texivora/sidebar-plugin';
import { SidebarItem, SidebarNote } from '@texivora/sidebar-ui-plugin';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { Plus } from 'lucide-react';
import { applicationQueryOptions } from '../../routes/_studio/-utils/queries';
import { collectionDragType } from '../../routes/_studio/projects/-components/editor/canvas/content-drop';
import { ExplorerGroup } from '../../routes/_studio/projects/-components/explorer';
import { usePermissionIn } from '../../routes/_studio/projects/-hooks/project-access';
import {
  collectionsQueryOptions,
  freshView,
} from '../../routes/_studio/projects/-utils/collections';
import { backendPart } from '../../routes/_studio/projects/-utils/parts';

const names = ['w-20', 'w-28', 'w-16'];

/** The Data screen's choice of data, while it is open for this project. */
function useShownData(projectId: string) {
  const data = useMatch({
    from: '/_studio/projects/$projectId/data',
    shouldThrow: false,
  });

  return data?.params.projectId === projectId ? data.search.env : undefined;
}

/** A link to each collection that someone looks for. */
function CollectionItems({
  projectId,
  backendId,
  search,
}: Omit<BackendProps, 'location'>) {
  const canCreate = usePermissionIn(projectId, 'editor.editData');
  const env = useShownData(projectId);
  const collections = useQuery(collectionsQueryOptions(projectId, backendId));
  const query = search.toLocaleLowerCase();
  const router = useRouter();
  const { collectionId } = useParams({ strict: false });
  const shown = collections.data?.filter((item) =>
    item.name.toLocaleLowerCase().includes(query),
  );

  return (
    <>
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
    </>
  );
}

/** The group of them in the sidebar. */
export function Collections({
  projectId,
  backendId,
  search,
}: Omit<BackendProps, 'location'>) {
  const canCreate = usePermissionIn(projectId, 'editor.editData');
  const env = useShownData(projectId);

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
      <CollectionItems
        projectId={projectId}
        backendId={backendId}
        search={search}
      />
    </ExplorerGroup>
  );
}

/** What of them someone sees who doesn't design. */
export function CollectionLinks({ projectId, search }: ContentProps) {
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find(({ id }) => id === projectId);
  const backend = project && backendPart(project.parts);

  return backend ? (
    <CollectionItems
      projectId={projectId}
      backendId={backend.id}
      search={search}
    />
  ) : (
    <SidebarNote content='No collections yet.' />
  );
}
