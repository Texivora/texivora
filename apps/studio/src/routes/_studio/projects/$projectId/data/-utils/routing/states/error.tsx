import { paneState } from '../../../../-layout';
import { DataLoadError } from '../../../-components/load-error';

/** Why the collections could not load, in the middle of the screen. */
export const errorState = paneState.createRenderState({
  state: 'Error',
  render: function DataError({ actions: _actions, ...props }, { composables }) {
    return (
      <composables.Ref {...props}>
        <DataLoadError />
      </composables.Ref>
    );
  },
});
