import { DataLoadError } from '../../../../-components/load-error';
import { detailFrame } from './frame';

export const detailErrorState = detailFrame.createRenderState({
  state: 'DetailError',
  render: function DetailErrorRender(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <DataLoadError />
      </composables.Ref>
    );
  },
});
