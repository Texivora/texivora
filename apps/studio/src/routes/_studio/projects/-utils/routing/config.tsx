import { defineResourceLayout } from '../../../-components/pages/layout';
import { createResourceConfig } from '../../../-layout';

const Page = defineResourceLayout.lazy({
  resource: 'projects',
  load: () => import('./layout'),
});

export const projectsConfig = createResourceConfig.forResource(
  'projects',
  createResourceConfig.fromPage(Page, {
    states: ['Loading', 'Error'],
  }),
);
