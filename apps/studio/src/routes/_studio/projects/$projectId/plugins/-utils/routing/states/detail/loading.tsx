import { createRenderState } from '../../../../../-layout';
import { PluginDetailSkeleton } from '../../../../-components/skeletons';

export const detailLoadingState = createRenderState({
  state: 'DetailLoading',
  render: function DetailLoadingRender() {
    return <PluginDetailSkeleton />;
  },
});
