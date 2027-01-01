import { createRenderState } from '../../../../../-components/pane-layout';
import { PluginsPaneSkeleton } from '../../../-components/skeletons';

/** The screen's own shape while the plugins load. */
export const loadingState = createRenderState({
  state: 'Loading',
  render: function PluginsLoading() {
    return <PluginsPaneSkeleton />;
  },
});
