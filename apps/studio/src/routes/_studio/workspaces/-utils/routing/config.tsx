import { createResourceConfig, defineResourceLayout } from '../../../-layout';

const Page = defineResourceLayout.lazy({
  resource: 'workspaces',
  load: () => import('./layout'),
});

export const workspacesConfig = createResourceConfig.forResource('workspaces', {
  component: <Page />,
  pendingComponent: <Page.Loading />,
  errorComponent: <Page.Error />,
  notFoundComponent: <Page.NotFound />,
  detail: {
    component: <Page.Detail />,
    pendingComponent: <Page.DetailLoading />,
    errorComponent: <Page.DetailError />,
    notFoundComponent: <Page.DetailNotFound />,
  },
});
