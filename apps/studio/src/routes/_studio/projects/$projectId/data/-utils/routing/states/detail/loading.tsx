import { createRenderState } from '../../../../../-layout';
import { CollectionSkeleton } from '../../../../-components/skeletons';

export const detailLoadingState = createRenderState({
  state: 'DetailLoading',
  render: function DetailLoadingRender() {
    return <CollectionSkeleton />;
  },
});
