import { Button } from '@texivora/ui/components/button';
import { type RefObject, useState } from 'react';
import { ListEnd } from '../../../-components/list-end';
import { viewPlugins } from '../../../-utils/plugins';
import { useCatalogView } from '../-hooks/catalog-view';
import { useOpenPacks, useProjectPlugins } from '../-hooks/project-plugins';
import { PluginCard } from './card';
import { PluginGrid } from './layout';
import { pluginListId } from './search';
import { PluginCardSkeletons } from './skeletons';

/** How many there are at first, and how many more each time the end is near. */
const pageSize = 24;

/** The plugins that match the search, a part at a time while scrolling. */
export function PluginList({
  scroller,
}: {
  scroller: RefObject<HTMLElement | null>;
}) {
  const { search: view, category } = useCatalogView();
  const plugins = viewPlugins(useProjectPlugins(), view, category);
  const openPacks = useOpenPacks();
  const includesOpenPacks =
    (!category || category === 'icons') &&
    (!view.show || view.show === 'available') &&
    view.source !== 'built-in';
  const waitingForPacks = includesOpenPacks && openPacks.isLoading;
  const viewKey = JSON.stringify([view, category]);
  const [page, setPage] = useState({ viewKey, limit: pageSize });
  // Another search starts again at the first ones.
  const limit = page.viewKey === viewKey ? page.limit : pageSize;

  return (
    <>
      <PluginGrid id={pluginListId} aria-label='Plugins'>
        {plugins.slice(0, limit).map((plugin) => (
          // An open pack stays the same card once the workspace has it.
          <PluginCard key={plugin.origin ?? plugin.id} plugin={plugin} />
        ))}
        {waitingForPacks && (
          <PluginCardSkeletons count={Math.max(pageSize - plugins.length, 0)} />
        )}
      </PluginGrid>
      {plugins.length > limit && (
        <ListEnd
          key={`${viewKey}:${limit}`}
          scroller={scroller}
          margin='600px'
          onReach={() => setPage({ viewKey, limit: limit + pageSize })}
        />
      )}
      {waitingForPacks && (
        <p role='status' className='sr-only'>
          Loading more icon packs
        </p>
      )}
      {includesOpenPacks && openPacks.isError && (
        <div
          role='alert'
          className='flex flex-wrap items-center justify-center gap-2 py-4 text-sm text-muted-foreground'
        >
          {openPacks.error.message}
          <Button
            size='sm'
            variant='outline'
            className='cursor-pointer'
            onClick={() => void openPacks.refetch()}
          >
            Try again
          </Button>
        </div>
      )}
      {plugins.length === 0 && !waitingForPacks && (
        <p
          role='status'
          className='py-8 text-center text-sm text-muted-foreground'
        >
          No plugins match.
        </p>
      )}
    </>
  );
}
