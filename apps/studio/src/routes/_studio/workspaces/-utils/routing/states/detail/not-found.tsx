import { createRenderState } from '../../../../../-components/pages/layout';
import { WorkspacesLayout } from '../../../../../-layout';

export const detailNotFoundState = createRenderState({
  state: 'DetailNotFound',
  render: function DetailNotFoundRender() {
    return <WorkspacesLayout.DetailNotFound />;
  },
});
