import { getRouteApi, Link, useParams } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import { Puzzle, SearchX } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useState } from 'react';
import { useProjectPlugins } from '../../-hooks/project-plugins';
import { viewPlugins } from '../../-utils/plugins';
import { PaneEmpty } from '../../$projectId/-layout';
import { PluginCard } from './card';
import { PluginDetail } from './detail';
import { PluginSearch } from './search';
import { PluginViewOptions } from './view-options';

const pluginsRoute = getRouteApi('/_studio/projects/$projectId/plugins');

/**
 * The plugins in a grid. Opening one slides it in from the right over three
 * quarters of the pane, while the grid becomes a list in the rest.
 */
export function PluginBrowser() {
  const { projectId } = pluginsRoute.useParams();
  const view = pluginsRoute.useSearch();
  const { pluginId } = useParams({ strict: false });
  const plugins = useProjectPlugins();
  const shown = viewPlugins(plugins, view);
  const open = pluginId !== undefined;
  const plugin = plugins.find(({ id }) => id === pluginId);
  // The list keeps the whole width until the plugin is in place, so that
  // cards are not cut off on their way.
  const [settled, setSettled] = useState(open);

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
        <AnimatePresence
          initial={false}
          onExitComplete={() => setSettled(false)}
        >
          {open && (
            <motion.div
              key='detail'
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              onAnimationComplete={() => setSettled(true)}
              className='absolute inset-y-0 right-0 w-full overflow-y-auto border-l bg-background @3xl/plugins:w-3/4'
            >
              {plugin ? (
                <PluginDetail key={plugin.id} plugin={plugin} />
              ) : (
                <PaneEmpty
                  icon={<SearchX />}
                  title='Plugin not found'
                  description='It may have been removed, or the link is wrong.'
                >
                  <Button asChild size='sm' variant='outline'>
                    <Link
                      to='/projects/$projectId/plugins'
                      params={{ projectId }}
                    >
                      Show all plugins
                    </Link>
                  </Button>
                </PaneEmpty>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
