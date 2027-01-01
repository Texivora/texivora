import { Outlet } from '@tanstack/react-router';
import { Puzzle } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { useRef, useState } from 'react';
import { paneState } from '../../../../../-components/pane-layout';
import { PaneEmpty } from '../../../../-layout';
import {
  PluginPanel,
  PluginsArea,
  PluginsColumn,
  PluginsScroller,
} from '../../../-components/layout';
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
      <PluginsArea>
        <PluginsScroller ref={scroller} layoutScroll beside={open && settled}>
          <PluginsColumn>
            <PluginList scroller={scroller} />
          </PluginsColumn>
        </PluginsScroller>
        {open && (
          <PluginPanel
            initial={settled ? false : { x: '100%' }}
            animate={{ x: 0 }}
            onAnimationComplete={() => setSettled(true)}
          >
            <Outlet />
          </PluginPanel>
        )}
      </PluginsArea>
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
