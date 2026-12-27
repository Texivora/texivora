import { createDefinedResourceLayout } from '@jfdevelops/react-layout';
import { reactNode } from '@jfdevelops/react-layout-adapter-zod';
import { Link } from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import {
  PageActions,
  PageDescription,
  PageHeading,
  PageTitle,
} from '@texivora/ui/components/page';
import { Plus } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { z } from 'zod';
import { StudioPageContent } from './-components/pages/content';
import { StudioPageMenu } from './-components/pages/menu';
import { StudioPage } from './-components/pages/page';
import { RetryPage } from './-components/pages/retry';
import {
  ApplicationCardSkeleton,
  ApplicationDetailSkeleton,
  CardGridSkeleton,
  DetailActionsSkeleton,
  DetailDescriptionSkeleton,
  DetailTitleSkeleton,
  WorkspaceCardSkeleton,
} from './-components/pages/skeleton';
import { StudioFrame } from './-components/shell/frame';
import { StudioHeaderSlot } from './-components/shell/header-slot';
import { NewTabLink } from './-components/tabs/new-tab-link';

function LoadingStatus({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div role='status' aria-label={label}>
      <span className='sr-only'>{label}</span>
      {children}
    </div>
  );
}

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

const ReusableLoading = createReusable({
  props: {
    include: {
      resources: ({ single }) => single(),
    },
  },
  fn: function Test({ resources }) {
    const cards = Array.from({ length: 15 }, (_, index) => {
      if (resources === 'workspaces') {
        // biome-ignore lint/suspicious/noArrayIndexKey: static list
        return <WorkspaceCardSkeleton key={index} />;
      }

      if (resources === 'projects') {
        // biome-ignore lint/suspicious/noArrayIndexKey: static list
        return <ApplicationCardSkeleton key={index} />;
      }

      return null;
    });

    return (
      <LoadingStatus label={`Loading ${resources}`}>
        <CardGridSkeleton>{cards}</CardGridSkeleton>
      </LoadingStatus>
    );
  },
});

const ReusableError = createReusable({
  props: {
    custom: {
      children: reactNode().optional(),
    },
  },
  fn: function ReusableError({ children }) {
    return (
      <Alert variant='destructive'>
        <AlertDescription>
          Unable to load this page.
          {children}
        </AlertDescription>
      </Alert>
    );
  },
});

defineLazyDefaults({
  Loading: function ResourceCodeLoading({ resource }) {
    return <ReusableLoading resources={resource} />;
  },
  Error: function ResourceCodeError() {
    return <ReusableError />;
  },
});

/** A studio page's header and content; each state fills only the content. */
export const layoutRenderState = createRenderState({
  state: 'Layout',
  props: {
    include: {
      title: 'optional',
      description: 'optional',
      actions: 'optional',
      menu: 'optional',
    },
  },
  render: function LayoutRender(
    { children, title, actions, menu },
    { composables },
  ) {
    return (
      <composables.Layout>
        <composables.Header>
          <StudioHeaderSlot name='heading'>
            <composables.Heading className='sr-only'>
              <composables.Title>{title ?? 'Studio'}</composables.Title>
            </composables.Heading>
          </StudioHeaderSlot>
          <StudioHeaderSlot name='actions'>
            <composables.Actions renderIf={actions || menu}>
              {actions}
              <composables.Menu renderIf={menu}>{menu}</composables.Menu>
            </composables.Actions>
          </StudioHeaderSlot>
        </composables.Header>
        <composables.Content>{children}</composables.Content>
      </composables.Layout>
    );
  },
});

const defaultRenderState = layoutRenderState.createRenderState({
  state: 'default',
  render: function DefaultRender(props, { composables }) {
    return <composables.Ref {...props} />;
  },
});

export const loadingRenderState = layoutRenderState.createRenderState({
  state: 'Loading',
  render: function LoadingRender(props, { composables, resources }) {
    return (
      <composables.Ref {...props}>
        <ReusableLoading resources={resources.current} />
      </composables.Ref>
    );
  },
});

export const errorRenderState = layoutRenderState.createRenderState({
  state: 'Error',
  props: {
    custom: {
      onRetry: z.function({ input: [], output: z.void() }).optional(),
    },
  },
  render: function ErrorRender({ onRetry, ...props }, { composables }) {
    return (
      <composables.Ref {...props}>
        <ReusableError>
          <RetryPage onRetry={onRetry} />
        </ReusableError>
      </composables.Ref>
    );
  },
});

const notFoundRenderState = layoutRenderState.createRenderState({
  state: 'NotFound',
  props: {
    include: 'all',
    custom: {
      notFoundActions: reactNode().optional(),
    },
  },
  render: function NotFoundRender(
    { notFoundActions, title, ...props },
    { composables, resources },
  ) {
    let resolvedTitle = title;

    if (resources.current === 'workspaces') {
      resolvedTitle = 'Workspace unavailable';
    }

    if (resources.current === 'projects') {
      resolvedTitle = 'Project unavailable';
    }

    return (
      <composables.Ref title={resolvedTitle} {...props}>
        <Empty className='border bg-card'>
          <EmptyHeader>
            <EmptyTitle>Resource unavailable</EmptyTitle>
            <EmptyDescription>
              This resource is unavailable or you do not have access.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {notFoundActions ?? (
              <Button asChild variant='outline'>
                <Link to={`/${resources.current}`}>
                  View {resources.current}
                </Link>
              </Button>
            )}
          </EmptyContent>
        </Empty>
      </composables.Ref>
    );
  },
});

const detailRenderState = layoutRenderState.as({
  state: 'Detail',
  displayName: 'DetailRender',
});

const detailLoadingRenderState = detailRenderState.createRenderState({
  state: 'DetailLoading',
  props: {
    include: 'all',
  },
  render: function DetailLoadingRender(props, { composables, resources }) {
    const content =
      resources.current === 'workspaces' ? (
        <CardGridSkeleton>
          <ApplicationCardSkeleton />
          <ApplicationCardSkeleton />
          <ApplicationCardSkeleton />
        </CardGridSkeleton>
      ) : (
        <ApplicationDetailSkeleton />
      );

    return (
      <composables.Ref
        {...props}
        title={<DetailTitleSkeleton />}
        description={<DetailDescriptionSkeleton />}
        actions={<DetailActionsSkeleton />}
      >
        <LoadingStatus label={`Loading ${resources.current ?? 'page'}`}>
          {content}
        </LoadingStatus>
      </composables.Ref>
    );
  },
});

const detailErrorRenderState = errorRenderState.createRenderState({
  state: 'DetailError',
  render: function DetailErrorRender(props, { composables }) {
    return <composables.Ref {...props} />;
  },
});

const detailNotFoundRenderState = notFoundRenderState.createRenderState({
  state: 'DetailNotFound',
  render: function DetailNotFoundRender(props, { composables }) {
    return <composables.Ref {...props} />;
  },
});

export const studioLayouts = defineResourceLayout.withShell({
  shell: {
    render: function ShellRender(_props, { children }) {
      return <StudioFrame>{children}</StudioFrame>;
    },
  },
  render: {
    ...defaultRenderState,
    ...loadingRenderState,
    ...errorRenderState,
    ...notFoundRenderState,
    ...detailRenderState,
    ...detailLoadingRenderState,
    ...detailErrorRenderState,
    ...detailNotFoundRenderState,
  },
});

export const { createResourceLayout, createResourceConfig } = studioLayouts;

function OpenInNewTab({ href }: { href: string }) {
  return (
    <DropdownMenuItem asChild>
      <NewTabLink href={href}>Open in new tab</NewTabLink>
    </DropdownMenuItem>
  );
}

export function StudioShell({ children }: { children: ReactNode }) {
  return <StudioFrame>{children}</StudioFrame>;
}

export const WorkspacesLayout = createResourceLayout({
  resource: 'workspaces',
  name: 'WorkspacesLayout',
  title: 'Workspaces',
  description: 'A focused home for each team, client or project.',
  actions: (
    <Button asChild>
      <Link to='/workspaces' search={{ editor: 'new' }}>
        <Plus />
        New workspace
      </Link>
    </Button>
  ),
  menu: <OpenInNewTab href='/workspaces' />,
});
