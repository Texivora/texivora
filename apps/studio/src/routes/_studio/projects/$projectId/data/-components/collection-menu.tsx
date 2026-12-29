import { useMutation } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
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
import { NewTabLink } from '../../../../-components/tabs/new-tab-link';
import { studioKeys } from '../../../../-utils/keybindings';
import { notify } from '../../../../-utils/notify';
import { Shortcut } from '../../../-components/editor/shortcut';
import { useBackendPart } from '../../../-hooks/backend-part';
import { useProjectPermission } from '../../../-hooks/project-access';
import { useQueryDock } from '../../../-hooks/query-dock';
import {
  deleteCollectionMutationOptions,
  freshView,
  type ProjectCollection,
  saveCollectionMutationOptions,
} from '../../../-utils/collections';
import { CollectionNav } from './layout';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const dataRoute = getRouteApi('/_studio/projects/$projectId/data');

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
  const { env } = dataRoute.useSearch();
  const canEditData = useProjectPermission('editor.editData');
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
          <NewTabLink
            href={`/projects/${projectId}/data/${collection.id}${env ? `?env=${env}` : ''}`}
          >
            <SquareArrowOutUpRight />
            Open in new tab
          </NewTabLink>
        </ContextMenuItem>
        {canEditData && (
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
              {shown ? (
                // On the same route, which keeps the item being edited.
                <Link
                  to='.'
                  search={(previous) => ({ ...previous, fields: 'edit' })}
                >
                  <Settings2 />
                  Edit fields
                </Link>
              ) : (
                <Link
                  from='/projects/$projectId/data'
                  to='/projects/$projectId/data/$collectionId'
                  params={{ projectId, collectionId: collection.id }}
                  search={(previous) => ({
                    ...previous,
                    ...freshView,
                    fields: 'edit',
                  })}
                >
                  <Settings2 />
                  Edit fields
                </Link>
              )}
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
  const dock = useQueryDock();
  const canEditData = useProjectPermission('editor.editData');

  if (!canEditData) {
    return null;
  }

  return (
    <SidebarMenuButton
      aria-label='Query'
      isActive={dock.open}
      aria-expanded={dock.open}
      aria-keyshortcuts='Control+J Meta+J'
      title='Toggle query panel'
      onClick={dock.toggle}
    >
      <Workflow className='size-4' />
      Query
      <span className='ml-auto flex items-center gap-2'>
        <Shortcut hotkey={studioKeys.queryPanel} />
        {dock.open ? (
          <PanelBottomClose
            className='size-4'
            aria-hidden
            data-slot='query-panel-close'
          />
        ) : (
          <PanelBottomOpen
            className='size-4'
            aria-hidden
            data-slot='query-panel-open'
          />
        )}
      </span>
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
  const canEditData = useProjectPermission('editor.editData');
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
          {canEditData && (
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
      <SidebarFooter className='h-14 shrink-0 justify-center border-t'>
        <SidebarMenu>
          <SidebarMenuItem>
            <QueryEntry />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </CollectionNav>
  );
}
