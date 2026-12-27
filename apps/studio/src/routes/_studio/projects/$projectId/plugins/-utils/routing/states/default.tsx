import { Outlet } from '@tanstack/react-router';
import { cn } from '@texivora/ui/lib/utils';
import { Puzzle } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { useRef, useState } from 'react';
import { PaneEmpty, paneState } from '../../../../-layout';
import { PluginList } from '../../../-components/list';
import { PluginSearch } from '../../../-components/search';
import { UploadIconsLink } from '../../../-components/upload-link';
import { PluginViewOptions } from '../../../-components/view-options';
import {
  useOpenPacks,
  usePluginPanelOpen,
  useProjectPlugins,
} from '../../../-hooks/project-plugins';

/** In the project bar: what finds and adds plugins. */
function PluginActions() {
  return (
    <>
      <PluginSearch />
      <PluginViewOptions />
      <UploadIconsLink />
    </>
  );
}

/**
 * The plugins in a grid. The page of one slides in from the right over three
 * quarters of the pane, while the grid becomes a list in the rest.
 */
function Plugins() {
  const scroller = useRef<HTMLDivElement>(null);
  const plugins = useProjectPlugins();
  const openPacks = useOpenPacks();
  const open = usePluginPanelOpen();
  // The list keeps the whole width until the page is in place, so that cards
  // are not cut off on their way.
  const [settled, setSettled] = useState(open);

  if (settled && !open) {
    setSettled(false);
  }

  if (
    plugins.length === 0 &&
    !open &&
    !openPacks.isLoading &&
    !openPacks.isError
  ) {
    return (
      <PaneEmpty
        icon={<Puzzle />}
        title='No plugins'
        description='Nothing was added to this project or its workspace yet.'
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
          ref={scroller}
          layoutScroll
          className={cn(
            'h-full overflow-x-hidden overflow-y-auto',
            open && settled && 'w-1/4 @max-3xl/plugins:invisible',
          )}
        >
          <div
            className={cn('flex flex-col gap-4 p-4', open && 'w-[25cqw] gap-3')}
          >
            <PluginList scroller={scroller} />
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

export const defaultState = paneState.createRenderState({
  state: 'default',
  render: function PluginsPage(props, { composables }) {
    return (
      <composables.Ref {...props} actions={<PluginActions />}>
        <Plugins />
      </composables.Ref>
    );
  },
});
