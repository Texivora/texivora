import {
  SiteScreen,
  SiteScreenSkeleton,
} from '../../-components/publish/site-screen';
import { SiteTitle } from '../../-components/publish/site-title';
import {
  defineResourceLayout,
  errorState,
  loadingStateOf,
  paneState,
} from '../-layout';

const siteScreenState = paneState.createRenderState({
  state: 'default',
  render: function SiteScreenPage(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <SiteScreen />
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
