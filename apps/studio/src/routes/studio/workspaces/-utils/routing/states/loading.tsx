import { createRenderState, WorkspacesLayout } from '../../../../-layout';
import { CardGridSkeleton, WorkspaceCardSkeleton } from '../../../../-components/page-skeleton';

export const loadingState = createRenderState({
  state: 'Loading',
  render: function LoadingRender() {
    return (
      <WorkspacesLayout>
        <div role='status' aria-label='Loading workspaces'>
          <span className='sr-only'>Loading workspaces</span>
          <CardGridSkeleton>
            <WorkspaceCardSkeleton />
            <WorkspaceCardSkeleton />
            <WorkspaceCardSkeleton />
          </CardGridSkeleton>
        </div>
      </WorkspacesLayout>
    );
  },
});
