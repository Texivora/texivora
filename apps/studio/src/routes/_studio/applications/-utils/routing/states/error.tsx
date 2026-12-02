import { ApplicationsLayout, createRenderState } from '../../../../-layout';

export const errorState = createRenderState({
  state: 'Error',
  render: function ErrorRender() {
    return <ApplicationsLayout.Error />;
  },
});
