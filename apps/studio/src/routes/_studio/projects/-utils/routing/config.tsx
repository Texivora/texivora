import { createResourceConfig, defineResourceLayout } from '../../../-layout';

const Page = defineResourceLayout.lazy({
  resource: 'projects',
  load: () => import('./layout'),
});

export const projectsConfig = createResourceConfig.forResource('projects', {
  component: <Page />,
  pendingComponent: <Page.Loading />,
  errorComponent: <Page.Error />,
});
