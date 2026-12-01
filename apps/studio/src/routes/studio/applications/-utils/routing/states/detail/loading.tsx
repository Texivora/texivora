import { ApplicationsLayout, createRenderState } from '../../../../../-layout';
import {
  ApplicationDetailSkeleton,
  DetailActionsSkeleton,
  DetailDescriptionSkeleton,
  DetailTitleSkeleton,
} from '../../../../../-components/page-skeleton';

export const detailLoadingState = createRenderState({
  state: 'DetailLoading',
  render: function DetailLoadingRender() {
    return (
      <ApplicationsLayout.Detail
        title={<DetailTitleSkeleton />}
        description={<DetailDescriptionSkeleton />}
        actions={<DetailActionsSkeleton />}
      >
        <div role='status' aria-label='Loading application'>
          <span className='sr-only'>Loading application</span>
          <ApplicationDetailSkeleton />
        </div>
      </ApplicationsLayout.Detail>
    );
  },
});
