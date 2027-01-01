import { getRouteApi } from '@tanstack/react-router';
import { defineResourceLayout, paneState } from '../../-components/pane-layout';
import {
  SiteScreen,
  SiteScreenSkeleton,
} from '../../-components/publish/site-screen';
import { SiteTitle } from '../../-components/publish/site-title';
import { errorState, loadingStateOf } from '../-layout';

const screenRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/site/$screen',
);

const siteScreenState = paneState.createRenderState({
  state: 'default',
  render: function SiteScreenPage(props, { composables }) {
    const { screen } = screenRoute.useParams();

    return (
      <composables.Ref {...props}>
        <SiteScreen screen={screen} />
      </composables.Ref>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...siteScreenState,
    ...loadingStateOf(SiteScreenSkeleton),
    ...errorState,
  },
});

export const SiteScreensPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'siteScreens',
  name: 'SiteScreensPane',
  title: <SiteTitle />,
  subject: 'this screen',
});
