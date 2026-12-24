import { getRouteApi } from '@tanstack/react-router';
import { DomainsView } from '../../-components/domains/domains-view';
import { SiteTabs } from '../../-components/publish/site-tabs';
import {
  defineResourceLayout,
  errorState,
  loadingState,
  paneState,
} from '../-layout';

const domainsRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/domains',
);

const domainsState = paneState.createRenderState({
  state: 'default',
  render: function DomainsPage(props, { composables }) {
    const { partId } = domainsRoute.useParams();

    return (
      <composables.Ref {...props}>
        <DomainsView partId={partId} />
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
