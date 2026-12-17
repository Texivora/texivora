import { useMutation } from '@tanstack/react-query';
import {
  getRouteApi,
  Link,
  useMatch,
  useNavigate,
  useSearch,
} from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { Input } from '@texivora/ui/components/input';
import {
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@texivora/ui/components/sidebar';
import {
  Check,
  PanelBottomClose,
  PanelBottomOpen,
  Pencil,
  Plus,
  Settings2,
  SquareArrowOutUpRight,
  Table2,
  Trash2,
  Workflow,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { NewTabLink } from '../../../-components/tabs/new-tab-link';
import { notify } from '../../../-utils/notify';
import { useBackendPart } from '../../-hooks/backend-part';
import { useProjectPermission } from '../../-hooks/project-access';
import {
  deleteCollectionMutationOptions,
  freshView,
  type ProjectCollection,
  saveCollectionMutationOptions,
} from '../../-utils/collections';
import { CollectionNav } from './layout';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Try again.';
}

/** A collection's name, edited in place; Enter saves and Escape cancels. */
function CollectionRename({
  collection,
  onDone,
}: {
  collection: ProjectCollection;
  onDone: () => void;
}) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const mutation = useMutation({
    ...saveCollectionMutationOptions(projectId),
    onError: (error) =>
      notify.error(`${collection.name} was not renamed`, errorMessage(error)),
  });

  function commit(name: string) {
    onDone();

    if (name.trim() === '' || name.trim() === collection.name) {
      return;
    }

    mutation.mutate({
      data: {
        projectId,
        partId: backend?.id ?? '',
        collectionId: collection.id,
        expectedRevision: collection.revision,
        name: name.trim(),
        slug: collection.slug,
        fields: collection.fields,
      },
    });
  }

  return (
    <Input
      autoFocus
      aria-label={`Rename ${collection.name}`}
      defaultValue={collection.name}
      maxLength={60}
      className='h-8'
      onFocus={(event) => event.currentTarget.select()}
      onBlur={(event) => commit(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          commit(event.currentTarget.value);
        }

        if (event.key === 'Escape') {
          event.preventDefault();
          onDone();
        }
      }}
    />
  );
}

/**
 * Opens, renames or deletes a collection from its place in the list. Delete
 * asks again in the menu itself before it removes the items too.
 */
function CollectionEntry({
  collection,
  shown,
  onRename,
}: {
  collection: ProjectCollection;
  shown: boolean;
  onRename: () => void;
}) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const navigate = useNavigate();
  const canDesign = useProjectPermission('design');
  const [confirming, setConfirming] = useState(false);
  // Rename starts once the menu has closed and given focus back.
  const renameNext = useRef(false);
  const deletion = useMutation({
    ...deleteCollectionMutationOptions(projectId),
    onSuccess: () => {
      notify.success(`Deleted ${collection.name}`);

      // The first remaining collection shows next.
      if (shown) {
        void navigate({
          from: '/projects/$projectId/data',
          to: '/projects/$projectId/data',
          params: { projectId },
          resetScroll: false,
          search: (previous) => ({ ...previous, ...freshView }),
        });
      }
    },
    onError: (error) =>
      notify.error(`${collection.name} was not deleted`, errorMessage(error)),
  });

  return (
    <ContextMenu onOpenChange={() => setConfirming(false)}>
      <ContextMenuTrigger asChild>
        <SidebarMenuButton asChild isActive={shown}>
          <Link
            from='/projects/$projectId/data'
            to='/projects/$projectId/data/$collectionId'
            params={{ projectId, collectionId: collection.id }}
            search={(previous) => ({ ...previous, ...freshView })}
            aria-current={shown ? 'page' : undefined}
          >
            <Table2 className='size-4' />
            <span className='truncate'>{collection.name}</span>
          </Link>
        </SidebarMenuButton>
      </ContextMenuTrigger>
      <ContextMenuContent
        onCloseAutoFocus={(event) => {
          if (renameNext.current) {
            event.preventDefault();
            renameNext.current = false;
            onRename();
          }
        }}
      >
        <ContextMenuItem asChild className='cursor-pointer'>
          <NewTabLink href={`/projects/${projectId}/data/${collection.id}`}>
            <SquareArrowOutUpRight />
            Open in new tab
          </NewTabLink>
        </ContextMenuItem>
        {canDesign && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem
              className='cursor-pointer'
              onSelect={() => {
                renameNext.current = true;
              }}
            >
              <Pencil />
              Rename
            </ContextMenuItem>
            <ContextMenuItem asChild className='cursor-pointer'>
              <Link
                from='/projects/$projectId/data'
                to='/projects/$projectId/data/$collectionId'
                params={{ projectId, collectionId: collection.id }}
                search={(previous) => ({
                  ...previous,
                  ...(shown ? {} : freshView),
                  fields: 'edit',
                })}
              >
                <Settings2 />
                Edit fields
              </Link>
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem
              variant='destructive'
              className='cursor-pointer'
              disabled={deletion.isPending}
              onSelect={(event) => {
                if (!confirming) {
                  // The menu stays open for the second, confirming choice.
                  event.preventDefault();
                  setConfirming(true);

                  return;
                }

                deletion.mutate({
                  data: {
                    projectId,
                    partId: backend?.id ?? '',
                    collectionId: collection.id,
                    expectedRevision: collection.revision,
                  },
                });
              }}
            >
              {confirming ? <Check /> : <Trash2 />}
              {confirming ? 'Delete with its items' : 'Delete'}
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** The query editor, for those who can read development data. */
function QueryEntry() {
  const navigate = useNavigate();
  const { queryDock } = useSearch({ strict: false });
  const canDesign = useProjectPermission('design');
  const querying = useMatch({
    from: '/_studio/projects/$projectId/data/query',
    shouldThrow: false,
  });
  const variable = useMatch({
    from: '/_studio/projects/$projectId/data/variables/$variableId',
    shouldThrow: false,
  });
  const open = Boolean(querying || variable || queryDock);
  const { projectId } = projectRoute.useParams();

  function toggle() {
    if (open && (querying || variable)) {
      void navigate({
        from: '/projects/$projectId/data',
        to: '/projects/$projectId/data',
        params: { projectId },
        search: (previous) => ({
          ...previous,
          queryDock: undefined,
          step: undefined,
        }),
      });
    } else {
      void navigate({
        to: '.',
        resetScroll: false,
        search: (previous) => ({
          ...previous,
          queryDock: open ? undefined : 'open',
        }),
      });
    }
  }

  if (!canDesign) {
    return null;
  }

  return (
    <SidebarMenuButton isActive={open} aria-expanded={open} onClick={toggle}>
      <Workflow className='size-4' />
      Query
      {open ? (
        <PanelBottomClose
          className='ml-auto'
          aria-hidden
          data-slot='query-panel-close'
        />
      ) : (
        <PanelBottomOpen
          className='ml-auto'
          aria-hidden
          data-slot='query-panel-open'
        />
      )}
    </SidebarMenuButton>
  );
}

/** The project's collections, with a way to add one for those who can. */
export function CollectionMenu({
  collections,
  shown,
}: {
  collections: ProjectCollection[];
  shown: ProjectCollection | undefined;
}) {
  const canDesign = useProjectPermission('design');
  const [renaming, setRenaming] = useState<string>();

  return (
    <CollectionNav aria-label='Collections'>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {collections.map((collection) => (
              <SidebarMenuItem key={collection.id}>
                {renaming === collection.id ? (
                  <CollectionRename
                    collection={collection}
                    onDone={() => setRenaming(undefined)}
                  />
                ) : (
                  <CollectionEntry
                    collection={collection}
                    shown={collection.id === shown?.id}
                    onRename={() => setRenaming(collection.id)}
                  />
                )}
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
          {canDesign && (
            <SidebarMenuButton
              asChild
              className='justify-start text-muted-foreground'
            >
              <Link
                to='.'
                search={(previous) => ({ ...previous, fields: 'new' })}
              >
                <Plus className='size-4' />
                New collection
              </Link>
            </SidebarMenuButton>
          )}
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className='border-t'>
        <SidebarMenu>
          <SidebarMenuItem>
            <QueryEntry />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </CollectionNav>
  );
}
