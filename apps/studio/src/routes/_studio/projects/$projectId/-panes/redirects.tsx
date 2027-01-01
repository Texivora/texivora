import { defineResourceLayout, paneState } from '../../-components/pane-layout';
import { RedirectsView } from '../../-components/redirects/redirects-view';
import { RedirectsSkeleton } from '../../-components/redirects/skeleton';
import { errorState, loadingStateOf } from '../-layout';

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
  title: 'Redirects',
  subject: 'redirects',
});
