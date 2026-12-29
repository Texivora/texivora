import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@texivora/ui/components/sidebar';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Columns3,
  PanelBottomOpen,
  Plus,
  Search,
  Workflow,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import {
  CollectionActions,
  CollectionHeader,
  CollectionView,
} from '../../../-components/collection-frame';
import { ScreenHeaderLoading } from '../../../-components/header-loading';
import { ProjectPane, ProjectPaneContent } from '../../../-components/pane';
import { useProjectPermission } from '../../../-hooks/project-access';
import {
  CollectionBody,
  CollectionNav,
  DataLayout,
  ItemsArea,
  ItemsFooter,
  ItemsToolbar,
} from './layout';

// More rows than any screen shows; the frame clips the rest.
const skeletonRows = Array.from({ length: 40 }, (_, row) => `row-${row}`);
const skeletonColumns = ['w-4', 'w-40', 'w-56', 'w-32', 'w-24', 'w-28'];
const skeletonCollections = ['w-24', 'w-32', 'w-20', 'w-28'];

/**
 * The search and column controls, which need no data, shown but disabled
 * until the items arrive.
 */
export function ItemsToolbarSkeleton() {
  return (
    <ItemsToolbar>
      <div className='relative'>
        <Search
          aria-hidden='true'
          className='pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground'
        />
        <Input
          disabled
          type='search'
          aria-label='Search'
          placeholder='Search'
          className='h-8 w-56 pl-8'
        />
      </div>
      <Button disabled size='sm' variant='outline' className='ml-auto'>
        <Columns3 className='size-4' />
        Columns
      </Button>
    </ItemsToolbar>
  );
}

/**
 * A table's shape while its items load: the header and rows filling the
 * space, which does not scroll, above disabled page controls.
 */
export function TableSkeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex min-h-0 flex-1 flex-col overflow-hidden', className)}
      {...props}
    >
      <div className='flex h-9 shrink-0 items-center gap-6 border-b px-4'>
        {skeletonColumns.map((width) => (
          <Skeleton key={width} className={cn('h-3.5', width)} />
        ))}
      </div>
      <div className='min-h-0 flex-1 overflow-hidden'>
        {skeletonRows.map((row) => (
          <div key={row} className='flex h-9 items-center gap-6 border-b px-4'>
            {skeletonColumns.map((width) => (
              <Skeleton key={width} className={cn('h-4', width)} />
            ))}
          </div>
        ))}
      </div>
      <ItemsFooter>
        <Skeleton className='h-4 w-16' />
        <div className='ml-auto flex items-center gap-2'>
          <span className='hidden @lg/items-footer:inline'>Rows per page</span>
          <Button
            disabled
            size='sm'
            variant='outline'
            className='w-20 justify-between'
          >
            25
            <ChevronsUpDown className='size-4 opacity-50' />
          </Button>
        </div>
        <Skeleton className='h-4 w-20' />
        <div className='flex items-center gap-1'>
          <Button
            disabled
            size='icon'
            variant='outline'
            className='size-8'
            aria-label='Previous page'
          >
            <ChevronLeft className='size-4' />
          </Button>
          <Button
            disabled
            size='icon'
            variant='outline'
            className='size-8'
            aria-label='Next page'
          >
            <ChevronRight className='size-4' />
          </Button>
        </div>
      </ItemsFooter>
    </div>
  );
}

/** A collection's shape while it loads. */
export function CollectionSkeleton() {
  return (
    <CollectionView>
      <CollectionHeader>
        <Skeleton className='h-5 w-28' />
        <Skeleton className='h-4 w-16' />
        <CollectionActions>
          <Skeleton className='h-8 w-20' />
          <Skeleton className='h-8 w-24' />
        </CollectionActions>
      </CollectionHeader>
      <CollectionBody>
        <ItemsArea>
          <ItemsToolbarSkeleton />
          <TableSkeleton />
        </ItemsArea>
      </CollectionBody>
    </CollectionView>
  );
}

/** The Data screen's shape while its collections load. */
export function DataSkeleton() {
  const canEditData = useProjectPermission('editor.editData');

  return (
    <DataLayout role='status' aria-label='Loading collections'>
      <ScreenHeaderLoading />
      <CollectionNav>
        <SidebarContent>
          <SidebarGroup>
            <SidebarMenu>
              {skeletonCollections.map((width) => (
                <SidebarMenuItem
                  key={width}
                  className='flex h-8 items-center gap-2 px-3'
                >
                  <Skeleton className='size-4' />
                  <Skeleton className={cn('h-4', width)} />
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
            {canEditData && (
              <Button
                disabled
                size='sm'
                variant='ghost'
                className='justify-start text-muted-foreground'
              >
                <Plus className='size-4' />
                New collection
              </Button>
            )}
          </SidebarGroup>
        </SidebarContent>
        {canEditData && (
          <SidebarFooter className='h-14 shrink-0 justify-center border-t'>
            <SidebarMenuButton disabled>
              <Workflow />
              Query
              <PanelBottomOpen className='ml-auto' />
            </SidebarMenuButton>
          </SidebarFooter>
        )}
      </CollectionNav>
      <CollectionSkeleton />
    </DataLayout>
  );
}

/**
 * The whole Data pane while its code and collections load, so the screen
 * keeps its shape from the first frame.
 */
export function DataPaneSkeleton() {
  return (
    <ProjectPane>
      <ProjectPaneContent>
        <DataSkeleton />
      </ProjectPaneContent>
    </ProjectPane>
  );
}
