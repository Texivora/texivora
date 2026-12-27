import { DomainsView } from '../../-components/domains/domains-view';
import { DomainsSkeleton } from '../../-components/domains/skeleton';
import { SiteTabs } from '../../-components/publish/site-tabs';
import {
  defineResourceLayout,
  errorState,
  loadingStateOf,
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
    ...loadingStateOf(DomainsSkeleton),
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
