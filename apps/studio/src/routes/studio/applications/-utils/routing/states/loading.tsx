import {
  ApplicationCardSkeleton,
  CardGridSkeleton,
} from '../../../../-components/page-skeleton';
import {
  ApplicationsLayout as ApplicationsLayout,
  createRenderState,
} from '../../../../-layout';

export const loadingState = createRenderState({
  state: 'Loading',
  render: function LoadingRender() {
    return (
      <ApplicationsLayout>
        <div role='status' aria-label='Loading applications'>
          <span className='sr-only'>Loading applications</span>
          <CardGridSkeleton>
            <ApplicationCardSkeleton />
            <ApplicationCardSkeleton />
            <ApplicationCardSkeleton />
          </CardGridSkeleton>
        </div>
      </ApplicationsLayout>
    );
  },
});
