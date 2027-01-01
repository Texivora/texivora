import { createRenderState } from '../../../../../-components/pane-layout';
import { CollectionSkeleton } from '../../../-components/skeletons';

export const loadingState = createRenderState({
  state: 'Loading',
  render: function CollectionLoading() {
    return <CollectionSkeleton />;
  },
});
