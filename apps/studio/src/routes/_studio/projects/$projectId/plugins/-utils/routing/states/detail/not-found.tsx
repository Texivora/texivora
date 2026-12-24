import { SearchX } from 'lucide-react';
import { PaneEmpty } from '../../../../../-layout';
import { detailFrame } from './frame';

export const detailNotFoundState = detailFrame.createRenderState({
  state: 'DetailNotFound',
  render: function DetailNotFoundRender(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <PaneEmpty
          icon={<SearchX />}
          title='Plugin not found'
          description='It may have been removed, or the link is wrong.'
        />
      </composables.Ref>
    );
  },
});
