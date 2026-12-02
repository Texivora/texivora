import { ApplicationsLayout, createRenderState } from '../../../../../-layout';

export const detailErrorState = createRenderState({
  state: 'DetailError',
  render: function DetailErrorRender() {
    return <ApplicationsLayout.DetailError />;
  },
});
