import { paneState } from '../../../../-layout';
import { DataSkeleton } from '../../../-components/skeletons';

/** The screen's own shape while its collections load. */
export const loadingState = paneState.createRenderState({
  state: 'Loading',
  render: function DataLoading(
    { actions: _actions, ...props },
    { composables },
  ) {
    return (
      <composables.Ref {...props}>
        <DataSkeleton />
      </composables.Ref>
    );
  },
});
