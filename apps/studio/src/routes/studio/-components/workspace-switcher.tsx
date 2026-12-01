import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { useSidebar } from '@texivora/ui/components/sidebar';
import { Check, LayoutGrid, Plus, Settings2, Trash2 } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { useWorkspace } from '../-hooks/workspace';
import { WorkspaceAvatar } from './workspace-avatar';

export function WorkspaceSwitcher({ children }: { children: ReactElement }) {
  const { workspaces: query, applications, selected } = useWorkspace();
  const { setOpenMobile } = useSidebar();
  const [open, setOpen] = useState(false);

  function closeMenus() {
    setOpen(false);
    setOpenMobile(false);
  }

  return (
    <div>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild title={selected?.name ?? 'All workspaces'}>
          {children}
        </DropdownMenuTrigger>
        <DropdownMenuContent align='start' className='w-72'>
          <DropdownMenuLabel>Your workspaces</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <Link to='/studio/applications' onClick={closeMenus}>
              <LayoutGrid />
              <span className='flex-1'>All workspaces</span>
              {!selected ? <Check aria-hidden='true' /> : null}
            </Link>
          </DropdownMenuItem>
          {query.data?.map((workspace) => (
            <ContextMenu key={workspace.id}>
              <ContextMenuTrigger asChild>
                <DropdownMenuItem asChild>
                  <Link
                    to='/studio/workspaces/$workspaceId'
                    params={{ workspaceId: workspace.id }}
                    aria-label={workspace.name}
                    aria-current={
                      workspace.id === selected?.id ? 'page' : undefined
                    }
                    onClick={closeMenus}
                  >
                    <WorkspaceAvatar
                      name={workspace.name}
                      imageUrl={workspace.imageUrl}
                      className='size-8 rounded-lg'
                    />
                    <span className='min-w-0 flex-1 truncate'>
                      {workspace.name}
                    </span>
                    <span
                      aria-hidden='true'
                      data-slot='application-count'
                      className='text-xs text-muted-foreground tabular-nums'
                    >
                      {applications.data?.filter(
                        (application) =>
                          application.workspaceId === workspace.id,
                      ).length ?? 0}
                    </span>
                    {workspace.id === selected?.id ? (
                      <Check aria-hidden='true' />
                    ) : null}
                  </Link>
                </DropdownMenuItem>
              </ContextMenuTrigger>
              <ContextMenuContent className='w-56'>
                <ContextMenuLabel>{workspace.name}</ContextMenuLabel>
                <ContextMenuSeparator />
                <ContextMenuItem asChild>
                  <Link
                    to='/studio/workspaces/$workspaceId'
                    params={{ workspaceId: workspace.id }}
                    onClick={closeMenus}
                  >
                    Open workspace
                  </Link>
                </ContextMenuItem>
                <ContextMenuItem asChild>
                  <Link
                    to='/studio/workspaces/$workspaceId'
                    params={{ workspaceId: workspace.id }}
                    target='_blank'
                    rel='noreferrer'
                    onClick={closeMenus}
                  >
                    Open in new tab
                  </Link>
                </ContextMenuItem>
                <ContextMenuSeparator />
                <ContextMenuItem asChild>
                  <Link
                    to='/studio/settings/workspaces/$workspaceId'
                    params={{ workspaceId: workspace.id }}
                    onClick={closeMenus}
                  >
                    <Settings2 />
                    Workspace settings
                  </Link>
                </ContextMenuItem>
                <ContextMenuItem asChild>
                  <Link
                    to='/studio/workspaces/$workspaceId'
                    params={{ workspaceId: workspace.id }}
                    search={{ panel: 'create-application' }}
                    onClick={closeMenus}
                  >
                    <Plus />
                    Register application
                  </Link>
                </ContextMenuItem>
                <ContextMenuSeparator />
                <ContextMenuItem asChild variant='destructive'>
                  <Link
                    to='/studio/workspaces/$workspaceId'
                    params={{ workspaceId: workspace.id }}
                    search={{ panel: 'delete' }}
                    onClick={closeMenus}
                  >
                    <Trash2 />
                    Delete workspace
                  </Link>
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to='/studio/workspaces' onClick={closeMenus}>
              <Settings2 />
              Manage workspaces…
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link
              to='/studio/workspaces'
              search={{ editor: 'new' }}
              onClick={closeMenus}
            >
              <Plus />
              Create workspace
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {query.isError ? (
        <p role='status' className='px-2 text-xs text-muted-foreground'>
          Unable to load workspaces.
          <Button variant='link' size='sm' onClick={() => void query.refetch()}>
            Retry
          </Button>
        </p>
      ) : null}
    </div>
  );
}
