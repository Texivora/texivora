import { createRenderState, WorkspacesLayout } from '../../../../-layout';

export const errorState = createRenderState({
  state: 'Error',
  render: function ErrorRender() {
    return <WorkspacesLayout.Error />;
  },
});
