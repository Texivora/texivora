import { Outlet, useParams } from '@tanstack/react-router';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { ScreenHeaderLoading } from '../../../-components/header-loading';
import { ProjectPane, ProjectPaneContent } from '../../../-components/pane';
import { useProjectPermission } from '../../../-hooks/project-access';
import { useCatalogView } from '../-hooks/catalog-view';
import { usePluginPanelOpen } from '../-hooks/project-plugins';
import { CatalogHeading } from './catalog-heading';
import { PluginCategories } from './categories';
import { PluginCloseButton } from './close-button';
import {
  PluginDetail,
  PluginDetailHeader,
  PluginDetailHeading,
} from './detail';
import {
  PluginCardContent,
  PluginCardFrame,
  PluginCardHeader,
  PluginCardIcons,
  PluginGrid,
  PluginIconGrid,
  PluginIconTile,
  PluginPanel,
  PluginsArea,
  PluginsColumn,
  PluginsScroller,
} from './layout';

const names = ['w-24', 'w-32', 'w-20', 'w-28', 'w-36'];
const icons = Array.from({ length: 6 }, (_, icon) => `icon-${icon}`);

/** The cards of plugins that are not known yet, for in a `PluginGrid`. */
export function PluginCardSkeletons({ count }: { count: number }) {
  const row = usePluginPanelOpen();
  const canDesign = useProjectPermission('workspace.installPlugins');

  return Array.from({ length: count }, (_, card) => (
    <PluginCardFrame key={`card-${card}`} aria-hidden='true'>
      <PluginCardContent>
        <PluginCardHeader>
          <Skeleton className='size-8 shrink-0' />
          <Skeleton className={cn('h-4', names[card % names.length])} />
          {!row && (
            <>
              <Skeleton className='h-5.5 w-12 rounded-full' />
              {canDesign && <Skeleton className='ml-auto h-8 w-16' />}
            </>
          )}
        </PluginCardHeader>
        {!row && (
          <>
            <div className='flex h-5 items-center'>
              <Skeleton className='h-3.5 w-3/5' />
            </div>
            <PluginCardIcons>
              {icons.map((icon) => (
                <Skeleton key={icon} className='size-5 rounded-sm' />
              ))}
            </PluginCardIcons>
          </>
        )}
      </PluginCardContent>
    </PluginCardFrame>
  ));
}

/** The page of a plugin while it loads. */
export function PluginDetailSkeleton() {
  const canDesign = useProjectPermission('workspace.installPlugins');

  return (
    <PluginDetail role='status' aria-label='Loading the plugin'>
      <PluginDetailHeader>
        <Skeleton className='size-14 shrink-0 rounded-xl' />
        <PluginDetailHeading>
          <div className='flex h-7 items-center gap-2'>
            <Skeleton className='h-5 w-40' />
            <Skeleton className='h-5.5 w-12 rounded-full' />
          </div>
          <div className='flex h-5 items-center'>
            <Skeleton className='h-3.5 w-56' />
          </div>
          <div className='flex h-4 items-center'>
            <Skeleton className='h-3 w-12' />
          </div>
          <div className='flex h-4 items-center gap-4'>
            <Skeleton className='h-3 w-24' />
            <Skeleton className='h-3 w-24' />
          </div>
        </PluginDetailHeading>
        {canDesign && <Skeleton className='h-8 w-16' />}
        <PluginCloseButton />
      </PluginDetailHeader>
      <div className='space-y-3'>
        <div className='flex h-5 items-center'>
          <Skeleton className='h-3.5 w-28' />
        </div>
        <PluginIconGrid>
          {icons.map((icon) => (
            <PluginIconTile key={icon}>
              <Skeleton className='size-7' />
              <Skeleton className='my-0.5 h-3 w-16' />
            </PluginIconTile>
          ))}
        </PluginIconGrid>
      </div>
      <div className='flex h-5 items-center'>
        <Skeleton className='h-3.5 w-96 max-w-full' />
      </div>
      <div className='flex h-5 items-center gap-6'>
        <Skeleton className='h-3.5 w-13' />
        <Skeleton className='h-3.5 w-8' />
      </div>
    </PluginDetail>
  );
}

/** The plugins, and the open one, while they load. */
export function PluginsSkeleton() {
  const open = usePluginPanelOpen();
  const { pluginId } = useParams({ strict: false });
  const { isListing } = useCatalogView();

  return (
    <PluginsArea>
      <PluginsScroller
        beside={open}
        role='status'
        aria-label='Loading the plugins'
        className='overflow-y-hidden'
      >
        <PluginsColumn>
          <CatalogHeading />
          <div aria-hidden='true' className='flex flex-wrap gap-2'>
            <Skeleton className='h-8 w-27' />
            <Skeleton className='h-8 w-25' />
          </div>
          {isListing ? (
            <PluginGrid>
              <PluginCardSkeletons count={24} />
            </PluginGrid>
          ) : (
            <PluginCategories />
          )}
        </PluginsColumn>
      </PluginsScroller>
      {open && (
        <PluginPanel>
          {/* Uploading icons needs nothing that is loading here. */}
          {pluginId ? <PluginDetailSkeleton /> : <Outlet />}
        </PluginPanel>
      )}
    </PluginsArea>
  );
}

/** The whole screen while its code loads too. */
export function PluginsPaneSkeleton() {
  return (
    <ProjectPane>
      <ScreenHeaderLoading />
      <ProjectPaneContent>
        <PluginsSkeleton />
      </ProjectPaneContent>
    </ProjectPane>
  );
}
