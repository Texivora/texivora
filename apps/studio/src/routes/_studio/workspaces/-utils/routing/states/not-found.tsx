import { createRenderState } from '../../../../-components/pages/layout';
import { WorkspacesLayout } from '../../../../-layout';

export const notFoundState = createRenderState({
  state: 'NotFound',
  render: function NotFoundRender() {
    return <WorkspacesLayout.NotFound />;
  },
});
