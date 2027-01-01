import { defineResourceLayout } from '../../../../-components/pane-layout';
import { defaultState } from './states/default';
import { errorState } from './states/error';
import { loadingState } from './states/loading';
import { notFoundState } from './states/not-found';

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...defaultState,
    ...loadingState,
    ...errorState,
    ...notFoundState,
  },
});

/** One collection, inside the Data screen. */
export const CollectionPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'collections',
  name: 'CollectionPane',
});
