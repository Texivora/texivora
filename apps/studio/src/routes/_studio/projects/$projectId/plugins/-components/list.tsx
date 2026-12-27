import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { motion } from 'motion/react';
import { type RefObject, useState } from 'react';
import { viewPlugins } from '../../../-utils/plugins';
import {
  useOpenPacks,
  usePluginPanelOpen,
  useProjectPlugins,
} from '../-hooks/project-plugins';
import { PluginCard } from './card';
import { pluginListId } from './search';

const pluginsRoute = getRouteApi('/_studio/projects/$projectId/plugins');

/** How many there are at first, and how many more each time the end is near. */
const pageSize = 24;

/** The plugins that match the search, a part at a time while scrolling. */
export function PluginList({
  scroller,
}: {
  scroller: RefObject<HTMLElement | null>;
}) {
  const view = pluginsRoute.useSearch();
  const narrow = usePluginPanelOpen();
  const plugins = viewPlugins(useProjectPlugins(), view);
  const openPacks = useOpenPacks();
  const viewKey = JSON.stringify([view.q, view.show, view.sort]);
  const [page, setPage] = useState({ viewKey, limit: pageSize });
  // Another search starts again at the first ones.
  const limit = page.viewKey === viewKey ? page.limit : pageSize;

  return (
    <>
      <ul
        id={pluginListId}
        aria-label='Plugins'
        className={
          narrow
            ? 'flex flex-col gap-2'
            : 'grid content-start gap-4 @3xl/plugins:grid-cols-2 @6xl/plugins:grid-cols-3'
        }
      >
        {plugins.slice(0, limit).map((plugin) => (
          // An open pack stays the same card once the workspace has it.
          <PluginCard key={plugin.origin ?? plugin.id} plugin={plugin} />
        ))}
      </ul>
      {plugins.length > limit && (
        <motion.div
          // A new one each time, because it only tells when it comes into view.
          key={`${viewKey}:${limit}`}
          viewport={{ root: scroller, margin: '600px' }}
          onViewportEnter={() => setPage({ viewKey, limit: limit + pageSize })}
          className='h-px'
        />
      )}
      {openPacks.isLoading && (
        <p
          role='status'
          className='flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground'
        >
          <Spinner /> Loading more icon packs
        </p>
      )}
      {openPacks.isError && (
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
      {plugins.length === 0 && openPacks.fetchStatus === 'idle' && (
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
