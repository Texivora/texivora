import { PaneLoading } from '../../../../../-layout';
import { detailFrame } from './frame';

export const detailLoadingState = detailFrame.createRenderState({
  state: 'DetailLoading',
  render: function DetailLoadingRender(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <PaneLoading subject='the plugin' />
      </composables.Ref>
    );
  },
});
