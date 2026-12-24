import { defineResourceLayout } from '../../../-layout';
import { defaultState } from './states/default';
import { detailState } from './states/detail/default';
import { detailErrorState } from './states/detail/error';
import { detailLoadingState } from './states/detail/loading';
import { detailNotFoundState } from './states/detail/not-found';
import { errorState } from './states/error';
import { loadingState } from './states/loading';

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...defaultState,
    ...loadingState,
    ...errorState,
    ...detailState,
    ...detailLoadingState,
    ...detailErrorState,
    ...detailNotFoundState,
  },
});

export const DataPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'data',
  name: 'DataPane',
  title: 'Data',
  toolbar: false,
  subject: 'collections',
});
