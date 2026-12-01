import { ApplicationsLayout, createRenderState } from '../../../../../-layout';

export const detailNotFoundState = createRenderState({
  state: 'DetailNotFound',
  render: function DetailNotFoundRender() {
    return <ApplicationsLayout.DetailNotFound />;
  },
});
