import { createResourceConfig, defineResourceLayout } from '../../../-layout';

const Page = defineResourceLayout.lazy({
  resource: 'workspaces',
  load: () => import('./layout'),
});

export const workspacesConfig = createResourceConfig.forResource(
  'workspaces',
  createResourceConfig.fromPage(Page, {
    states: [
      'Loading',
      'Error',
      'NotFound',
      'Detail',
      'DetailLoading',
      'DetailError',
      'DetailNotFound',
    ],
  }),
);
