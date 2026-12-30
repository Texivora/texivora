import { DataLoadError } from '../../../-components/load-error';
import { collectionFrame } from './frame';

export const errorState = collectionFrame.createRenderState({
  state: 'Error',
  render: function CollectionError(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <DataLoadError />
      </composables.Ref>
    );
  },
});
