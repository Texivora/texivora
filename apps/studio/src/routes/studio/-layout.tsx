import { defineResourceLayout } from '@jfdevelops/react-layout';

import { reactNode } from '@jfdevelops/react-layout-adapter-zod';

import { PageActions, PageHeading, PageTitle, PageDescription } from '@management-platform/ui/components/page';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent } from '@management-platform/ui/components/empty';

import { StudioFrame } from './-components/frame';

import { StudioPageHeader } from './-components/page-header';

import { StudioPageMenu } from './-components/page-menu';

import { StudioPage } from './-components/page';

import { StudioPageContent } from './-components/page-content';

export const studioLayouts = defineResourceLayout.withLayout({
  resources: ['workspaces', 'applications'],
  shell: {
    render: function ShellRender(_props, { children }) {
      return <StudioFrame>{children}</StudioFrame>;
    },
  },
  layout: {
    props: { custom: { children: reactNode().optional() } },
    composables: (create) => ({
      Layout: create({ name: ({ capitalize, resource }) => capitalize(resource) + 'Page', wrapWith: StudioPage }),
      Header: create({ name: ({ capitalize, resource }) => capitalize(resource) + 'Header', wrapWith: StudioPageHeader }),
      Heading: create({ name: ({ capitalize, resource }) => capitalize(resource) + 'Heading', wrapWith: PageHeading }),
      Title: create({ name: ({ capitalize, resource }) => capitalize(resource) + 'Title', wrapWith: PageTitle }),
      Description: create({ name: ({ capitalize, resource }) => capitalize(resource) + 'Description', wrapWith: PageDescription }),
      Actions: create({ name: ({ capitalize, resource }) => capitalize(resource) + 'Actions', wrapWith: PageActions }),
      Menu: create({ name: ({ capitalize, resource }) => capitalize(resource) + 'Menu', wrapWith: StudioPageMenu }),
      Content: create({ name: ({ capitalize, resource }) => capitalize(resource) + 'Content', wrapWith: StudioPageContent }),
    }),
    render: {
      default: function ResourcePage({ children }, { composables }) {
        return <composables.Layout>{children}</composables.Layout>;
      },
      Loading: function ResourceLoading() {
        return (
          <p role="status" className="py-8 text-sm text-muted-foreground">
            Loading…
          </p>
        );
      },
      Error: function ResourceError({ children }) {
        return (
          <Alert variant="destructive">
            <AlertDescription>Unable to load this page. {children}</AlertDescription>
          </Alert>
        );
      },
      NotFound: function ResourceNotFound({ children }) {
        return (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyTitle>Resource unavailable</EmptyTitle>
              <EmptyDescription>This resource is unavailable or you do not have access.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>{children}</EmptyContent>
          </Empty>
        );
      },
    },
  },
});

export const { Shell: StudioShell, createResourceLayout } = studioLayouts;
