import { createRenderState } from '../../../../../-components/pages/layout';
import {
  ApplicationCardSkeleton,
  CardGridSkeleton,
  DetailActionsSkeleton,
  DetailDescriptionSkeleton,
  DetailTitleSkeleton,
} from '../../../../../-components/pages/skeleton';
import { WorkspacesLayout } from '../../../../../-layout';

export const detailLoadingState = createRenderState({
  state: 'DetailLoading',
  render: function DetailLoadingRender() {
    return (
      <WorkspacesLayout.Detail
        title={<DetailTitleSkeleton />}
        description={<DetailDescriptionSkeleton />}
        actions={<DetailActionsSkeleton />}
      >
        <div role='status' aria-label='Loading workspace'>
          <span className='sr-only'>Loading workspace</span>
          <CardGridSkeleton>
            <ApplicationCardSkeleton />
            <ApplicationCardSkeleton />
            <ApplicationCardSkeleton />
          </CardGridSkeleton>
        </div>
      </WorkspacesLayout.Detail>
    );
  },
});
