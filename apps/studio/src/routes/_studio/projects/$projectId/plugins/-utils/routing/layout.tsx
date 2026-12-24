import {
  defineResourceLayout,
  errorState,
  loadingState,
} from '../../../-layout';
import { defaultState } from './states/default';
import { detailState } from './states/detail/default';
import { detailErrorState } from './states/detail/error';
import { detailLoadingState } from './states/detail/loading';
import { detailNotFoundState } from './states/detail/not-found';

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

export const PluginsPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'plugins',
  name: 'PluginsPane',
  title: 'Plugins',
  subject: 'the plugins',
  // Its tab and the sidebar already name it, and it has no actions of its own.
  toolbar: false,
});
