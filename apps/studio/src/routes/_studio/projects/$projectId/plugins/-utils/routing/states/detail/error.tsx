import { PaneError } from '../../../../../../-components/pane-boundary';
import { detailFrame } from './frame';

export const detailErrorState = detailFrame.createRenderState({
  state: 'DetailError',
  render: function DetailErrorRender(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <PaneError subject='the plugin' />
      </composables.Ref>
    );
  },
});
