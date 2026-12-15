import { reactNode } from '@jfdevelops/react-layout-adapter-zod';
import { useQueryErrorResetBoundary } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { Spinner } from '@texivora/ui/components/spinner';
import { z } from 'zod';
import { defineResourceSurface } from '../../-layout';
import {
  ProjectPane,
  ProjectPaneActions,
  ProjectPaneContent,
  ProjectPaneTitle,
  ProjectPaneToolbar,
} from '../-components/pane';

export const {
  defineResourceLayout,
  createRenderState,
  createReusable,
  defineLazyDefaults,
} = defineResourceSurface({
  resources: ['assets', 'theme', 'releases'],
  host: { resources: ['projects'] },
  options: {
    title: reactNode(),
    /** What the screen shows, for its loading and error messages. */
    subject: z.string(),
    actions: reactNode().optional(),
  },
  composables: (create) => ({
    Pane: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Pane`,
      wrapWith: ProjectPane,
    }),
    Toolbar: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Toolbar`,
      wrapWith: ProjectPaneToolbar,
    }),
    Title: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Title`,
      wrapWith: ProjectPaneTitle,
    }),
    Actions: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Actions`,
      wrapWith: ProjectPaneActions,
    }),
    Content: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Content`,
      wrapWith: ProjectPaneContent,
    }),
  }),
});

/** A screen's message when it has nothing to show yet. */
export const PaneEmpty = createReusable({
  props: {
    custom: {
      icon: reactNode(),
      title: reactNode(),
      description: reactNode(),
      children: reactNode().optional(),
    },
  },
  fn: function PaneEmpty({ icon, title, description, children }) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant='icon'>{icon}</EmptyMedia>
          <EmptyTitle>{title}</EmptyTitle>
          <EmptyDescription>{description}</EmptyDescription>
        </EmptyHeader>
        {children}
      </Empty>
    );
  },
});

/** A pane's toolbar and content; each state fills only the content. */
export const paneState = createRenderState({
  state: 'Pane',
  props: {
    include: { title: 'optional', subject: 'optional', actions: 'optional' },
  },
  render: function PaneRender({ children, title, actions }, { composables }) {
    return (
      <composables.Pane>
        <composables.Toolbar>
          <composables.Title>{title}</composables.Title>
          <composables.Actions renderIf={actions}>
            {actions}
          </composables.Actions>
        </composables.Toolbar>
        <composables.Content>{children}</composables.Content>
      </composables.Pane>
    );
  },
});

const defaultState = paneState.createRenderState({
  state: 'default',
  render: function DefaultRender(props, { composables }) {
    return <composables.Ref {...props} />;
  },
});

export const loadingState = paneState.createRenderState({
  state: 'Loading',
  render: function LoadingRender(
    { actions: _actions, ...props },
    { composables },
  ) {
    return (
      <composables.Ref {...props}>
        <p
          role='status'
          className='flex items-center gap-2 p-4 text-sm text-muted-foreground'
        >
          <Spinner /> Loading {props.subject}
        </p>
      </composables.Ref>
    );
  },
});

/** Loads the screen again, refetching the queries that failed. */
function PaneRetry() {
  const router = useRouter();
  const queries = useQueryErrorResetBoundary();

  return (
    <Button
      size='sm'
      variant='outline'
      className='cursor-pointer'
      onClick={() => {
        queries.reset();
        void router.invalidate();
      }}
    >
      Retry
    </Button>
  );
}

export const errorState = paneState.createRenderState({
  state: 'Error',
  render: function ErrorRender(
    { actions: _actions, ...props },
    { composables },
  ) {
    return (
      <composables.Ref {...props}>
        <div role='alert' className='space-y-2 p-4 text-sm'>
          <p>Unable to load {props.subject}.</p>
          <PaneRetry />
        </div>
      </composables.Ref>
    );
  },
});

defineLazyDefaults({
  Loading: function PaneModuleLoading() {
    return (
      <p className='flex items-center gap-2 p-4 text-sm text-muted-foreground'>
        <Spinner /> Loading
      </p>
    );
  },
  Error: function PaneModuleError() {
    return (
      <p role='alert' className='p-4 text-sm'>
        Unable to open this screen.
      </p>
    );
  },
});

const { createResourceConfig } = defineResourceLayout({
  render: {
    ...defaultState,
    ...loadingState,
    ...errorState,
  },
});

// Each pane's page loads with its module, as a route's component would.
const AssetsPane = defineResourceLayout.lazy({
  resource: 'assets',
  load: () => import('./-panes/assets'),
});

const ThemePane = defineResourceLayout.lazy({
  resource: 'theme',
  load: () => import('./-panes/theme'),
});

export const projectPaneConfig = createResourceConfig({
  assets: {
    component: <AssetsPane />,
    pendingComponent: <AssetsPane.Loading />,
    errorComponent: <AssetsPane.Error />,
  },
  theme: {
    component: <ThemePane />,
    pendingComponent: <ThemePane.Loading />,
    errorComponent: <ThemePane.Error />,
  },
});

export const renderProjectPane = projectPaneConfig.createRenderer({
  params: { include: { keys: true } },
  render: ({ getComponentForPath, params, path }) => {
    const getComponent = getComponentForPath(path);

    return getComponent()[params.componentKey];
  },
  factory: {
    render: (_, { context }) => {
      return () => <context.Component componentKey={context.componentKey} />;
    },
  },
});
