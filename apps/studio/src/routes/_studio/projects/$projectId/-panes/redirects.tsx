import { SiteTabs } from '../../-components/publish/site-tabs';
import { RedirectsView } from '../../-components/redirects/redirects-view';
import { RedirectsSkeleton } from '../../-components/redirects/skeleton';
import {
  defineResourceLayout,
  errorState,
  loadingStateOf,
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
    ...loadingStateOf(RedirectsSkeleton),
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
