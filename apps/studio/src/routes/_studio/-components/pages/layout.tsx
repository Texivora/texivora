import { createDefinedResourceLayout } from '@jfdevelops/react-layout';
import { reactNode } from '@jfdevelops/react-layout-adapter-zod';
import {
  PageActions,
  PageDescription,
  PageHeading,
  PageTitle,
} from '@texivora/ui/components/page';
import { Fragment } from 'react';
import { StudioPageContent } from './content';
import { StudioPageMenu } from './menu';
import { StudioPage } from './page';

export const {
  defineResourceLayout,
  defineResourceSurface,
  defineLazyDefaults,
  resources,
  createRenderState,
  createReusable,
} = createDefinedResourceLayout({
  resources: ['workspaces', 'projects'],
  options: {
    title: reactNode(),
    description: reactNode().optional(),
    actions: reactNode().optional(),
    menu: reactNode().optional(),
  },
  composables: (create) => ({
    Layout: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Page`,
      wrapWith: StudioPage,
    }),
    Header: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Header`,
      wrapWith: Fragment,
    }),
    Heading: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Heading`,
      wrapWith: PageHeading,
    }),
    Title: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Title`,
      wrapWith: PageTitle,
    }),
    Description: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Description`,
      wrapWith: PageDescription,
    }),
    Actions: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Actions`,
      wrapWith: PageActions,
    }),
    Menu: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Menu`,
      wrapWith: StudioPageMenu,
    }),
    Content: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Content`,
      wrapWith: StudioPageContent,
    }),
  }),
});
