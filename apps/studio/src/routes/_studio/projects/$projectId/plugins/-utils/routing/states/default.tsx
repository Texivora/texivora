import { Outlet } from '@tanstack/react-router';
import { MotionConfig } from 'motion/react';
import { useRef, useState } from 'react';
import { paneState } from '../../../../../-components/pane-layout';
import { CatalogFilters } from '../../../-components/catalog-filters';
import { CatalogHeading } from '../../../-components/catalog-heading';
import { PluginCategories } from '../../../-components/categories';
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
import { useCatalogView } from '../../../-hooks/catalog-view';
import { usePluginPanelOpen } from '../../../-hooks/project-plugins';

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
  const { isListing } = useCatalogView();
  const open = usePluginPanelOpen();
  // The list keeps the whole width until the page is in place, so that cards
  // are not cut off on their way.
  const [settled, setSettled] = useState(open);

  if (settled && !open) {
    setSettled(false);
  }

  return (
    <MotionConfig
      reducedMotion='user'
      transition={{ duration: 0.35, ease: [0.32, 0.72, 0, 1] }}
    >
      <PluginsArea>
        <PluginsScroller ref={scroller} layoutScroll beside={open && settled}>
          <PluginsColumn>
            <CatalogHeading />
            <CatalogFilters />
            {isListing ? (
              <PluginList scroller={scroller} />
            ) : (
              <PluginCategories />
            )}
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
