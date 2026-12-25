import { SiteTabs } from '../../-components/publish/site-tabs';
import { RedirectsView } from '../../-components/redirects/redirects-view';
import {
  defineResourceLayout,
  errorState,
  loadingState,
  paneState,
} from '../-layout';

const redirectsState = paneState.createRenderState({
  state: 'default',
  render: function RedirectsPage(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <RedirectsView />
      </composables.Ref>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...redirectsState,
    ...loadingState,
    ...errorState,
  },
});

export const RedirectsPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'redirects',
  name: 'RedirectsPane',
  title: <SiteTabs />,
  subject: 'redirects',
});
