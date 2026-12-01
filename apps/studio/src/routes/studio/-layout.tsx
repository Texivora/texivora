import { defineResourceLayout } from '@jfdevelops/react-layout';

import { reactNode } from '@jfdevelops/react-layout-adapter-zod';

import { z } from 'zod';

import type { ReactNode } from 'react';

import { Button } from '@texivora/ui/components/button';

import { PageActions, PageHeading, PageTitle, PageDescription } from '@texivora/ui/components/page';

import { Alert, AlertDescription } from '@texivora/ui/components/alert';

import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent } from '@texivora/ui/components/empty';

import { StudioFrame } from './-components/frame';

import { StudioPageHeader } from './-components/page-header';

import { StudioPageMenu } from './-components/page-menu';

import { StudioPage } from './-components/page';

import { StudioPageContent } from './-components/page-content';

export const studioLayouts = defineResourceLayout.withLayout({
  resources: ['workspaces', 'applications'],
  options: {
    title: reactNode(),
    description: reactNode().optional(),
    actions: reactNode().optional(),
    menu: reactNode().optional(),
    notFoundActions: reactNode().optional(),
  },
  shell: {
    render: function ShellRender(_props, { children }) {
      return <StudioFrame>{children}</StudioFrame>;
    },
  },
  layout: {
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
      default: {
        props: {
          include: { title: 'optional', description: 'optional', actions: 'optional', menu: 'optional', notFoundActions: 'optional' },
          custom: {
            children: reactNode().optional(),
            pending: z.boolean().optional(),
            failed: z.boolean().optional(),
            notFound: z.boolean().optional(),
            onRetry: z.function({ input: [], output: z.void() }).optional(),
          },
        },
        render: function ResourcePage(
          { title, description, actions, menu, children, pending, failed, notFound, onRetry, notFoundActions },
          { composables },
        ) {
          return (
            <composables.Layout>
              <composables.Header>
                <composables.Heading>
                  <composables.Title>{title ?? 'Studio'}</composables.Title>
                  {description ? <composables.Description>{description}</composables.Description> : null}
                </composables.Heading>
                {actions || menu ? (
                  <composables.Actions>
                    {actions}
                    {menu ? <composables.Menu>{menu}</composables.Menu> : null}
                  </composables.Actions>
                ) : null}
              </composables.Header>
              <composables.Content>
                {pending ? (
                  <ResourceLoading />
                ) : failed ? (
                  <ResourceError>
                    {onRetry ? (
                      <Button variant="link" onClick={() => onRetry()}>
                        Try again
                      </Button>
                    ) : null}
                  </ResourceError>
                ) : notFound ? (
                  <ResourceNotFound>{notFoundActions}</ResourceNotFound>
                ) : (
                  children
                )}
              </composables.Content>
            </composables.Layout>
          );
        },
      },
      Loading: ResourceLoading,
      Error: ResourceError,
      NotFound: ResourceNotFound,
    },
  },
});

export const { Shell: StudioShell, createResourceLayout } = studioLayouts;

function ResourceLoading() {
  return (
    <p role="status" className="py-8 text-sm text-muted-foreground">
      Loading…
    </p>
  );
}

function ResourceError({ children }: { children?: ReactNode }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>Unable to load this page. {children}</AlertDescription>
    </Alert>
  );
}

function ResourceNotFound({ children }: { children?: ReactNode }) {
  return (
    <Empty className="border bg-card">
      <EmptyHeader>
        <EmptyTitle>Resource unavailable</EmptyTitle>
        <EmptyDescription>This resource is unavailable or you do not have access.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>{children}</EmptyContent>
    </Empty>
  );
}
