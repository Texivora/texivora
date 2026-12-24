import { getRouteApi, Outlet, useParams } from '@tanstack/react-router';
import { cn } from '@texivora/ui/lib/utils';
import { Puzzle } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { useState } from 'react';
import { viewPlugins } from '../../-utils/plugins';
import {
  defineResourceLayout,
  errorState,
  loadingState,
  PaneEmpty,
  paneState,
} from '../-layout';
import { PluginCard } from './-components/card';
import { PluginSearch } from './-components/search';
import { PluginViewOptions } from './-components/view-options';
import { useProjectPlugins } from './-hooks/project-plugins';

const pluginsRoute = getRouteApi('/_studio/projects/$projectId/plugins');

/**
 * The plugins in a grid. The page of one slides in from the right over three
 * quarters of the pane, while the grid becomes a list in the rest.
 */
function Plugins() {
  const view = pluginsRoute.useSearch();
  const { pluginId } = useParams({ strict: false });
  const plugins = useProjectPlugins();
  const shown = viewPlugins(plugins, view);
  const open = pluginId !== undefined;
  // The list keeps the whole width until the page is in place, so that cards
  // are not cut off on their way.
  const [settled, setSettled] = useState(open);

  if (settled && !open) {
    setSettled(false);
  }

  if (plugins.length === 0) {
    return (
      <PaneEmpty
        icon={<Puzzle />}
        title='No plugins'
        description='The project’s owners have not installed any plugins.'
      />
    );
  }

  return (
    <MotionConfig
      reducedMotion='user'
      transition={{ duration: 0.35, ease: [0.32, 0.72, 0, 1] }}
    >
      <div className='@container/plugins relative min-h-0 flex-1 overflow-hidden'>
        <motion.div
          layoutScroll
          className={cn(
            'h-full overflow-x-hidden overflow-y-auto',
            open && settled && 'w-1/4 @max-3xl/plugins:invisible',
          )}
        >
          <div
            className={cn('flex flex-col gap-4 p-4', open && 'w-[25cqw] gap-3')}
          >
            <motion.div
              layout='position'
              role='search'
              className='flex flex-wrap items-center gap-2'
            >
              <PluginSearch />
              <PluginViewOptions />
            </motion.div>
            <ul
              aria-label='Plugins'
              className={
                open
                  ? 'flex flex-col gap-2'
                  : 'grid content-start gap-4 @3xl/plugins:grid-cols-2 @6xl/plugins:grid-cols-3'
              }
            >
              {shown.map((item) => (
                <PluginCard key={item.id} plugin={item} />
              ))}
            </ul>
            {shown.length === 0 && (
              <p
                role='status'
                className='py-8 text-center text-sm text-muted-foreground'
              >
                No plugins match.
              </p>
            )}
          </div>
        </motion.div>
        {open && (
          <motion.div
            initial={settled ? false : { x: '100%' }}
            animate={{ x: 0 }}
            onAnimationComplete={() => setSettled(true)}
            className='absolute inset-y-0 right-0 w-full overflow-y-auto border-l bg-background @3xl/plugins:w-3/4'
          >
            <Outlet />
          </motion.div>
        )}
      </div>
    </MotionConfig>
  );
}

const pluginsState = paneState.createRenderState({
  state: 'default',
  render: function PluginsPage(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <Plugins />
      </composables.Ref>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...pluginsState,
    ...loadingState,
    ...errorState,
  },
});

export const PluginsPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'plugins',
  name: 'PluginsPane',
  title: 'Plugins',
  subject: 'the plugins',
});
