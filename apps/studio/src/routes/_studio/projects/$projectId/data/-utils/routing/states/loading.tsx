import { createRenderState } from '../../../../-layout';
import { CollectionSkeleton } from '../../../-components/skeletons';

export const loadingState = createRenderState({
  state: 'Loading',
  render: function CollectionLoading() {
    return <CollectionSkeleton />;
  },
});
