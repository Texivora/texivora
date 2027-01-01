import { defineResourceLayout } from '../../../../-components/pane-layout';
import { errorState } from '../../../-layout';
import { defaultState } from './states/default';
import { detailState } from './states/detail/default';
import { detailErrorState } from './states/detail/error';
import { detailLoadingState } from './states/detail/loading';
import { detailNotFoundState } from './states/detail/not-found';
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

export const PluginsPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'plugins',
  name: 'PluginsPane',
  // Its tab and the sidebar already name it to those who see them.
  title: <span className='sr-only'>Plugins</span>,
  subject: 'the plugins',
});
