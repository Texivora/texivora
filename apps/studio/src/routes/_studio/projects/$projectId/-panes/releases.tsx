import { getRouteApi } from '@tanstack/react-router';
import { defineResourceLayout, paneState } from '../../-components/pane-layout';
import { UnpublishSite } from '../../-components/publish/unpublish-site';
import { ReleasesSkeleton } from '../../-components/releases-skeleton';
import { ReleasesView } from '../../-components/releases-view';
import { errorState, loadingStateOf } from '../-layout';

const releasesRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/releases',
);

/** An app's releases, with the one in the URL shown in a preview. */
const releasesState = paneState.createRenderState({
  state: 'default',
  render: function ReleasesPage(props, { composables }) {
    const { partId } = releasesRoute.useParams();
    const { release, page } = releasesRoute.useSearch();

    return (
      <composables.Ref {...props}>
        <ReleasesView partId={partId} releaseId={release} page={page} />
      </composables.Ref>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...releasesState,
    ...loadingStateOf(ReleasesSkeleton),
    ...errorState,
  },
});

export const ReleasesPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'releases',
  name: 'ReleasesPane',
  title: 'Releases',
  actions: <UnpublishSite />,
  subject: 'releases',
});
