import { createRenderState, WorkspacesLayout } from '../../../../../-layout';

export const detailErrorState = createRenderState({
  state: 'DetailError',
  render: function DetailErrorRender() {
    return <WorkspacesLayout.DetailError />;
  },
});
