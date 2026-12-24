import { DomainsView } from '../../-components/domains/domains-view';
import { SiteTabs } from '../../-components/publish/site-tabs';
import {
  defineResourceLayout,
  errorState,
  loadingState,
  paneState,
} from '../-layout';

const domainsState = paneState.createRenderState({
  state: 'default',
  render: function DomainsPage(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <DomainsView />
      </composables.Ref>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...domainsState,
    ...loadingState,
    ...errorState,
  },
});

export const DomainsPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'domains',
  name: 'DomainsPane',
  title: <SiteTabs />,
  subject: 'domains',
});
