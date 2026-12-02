import { ApplicationsLayout, createRenderState } from '../../../../-layout';

export const notFoundState = createRenderState({
  state: 'NotFound',
  render: function NotFoundRender() {
    return <ApplicationsLayout.NotFound />;
  },
});
