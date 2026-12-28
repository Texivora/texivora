import { reactNode } from '@jfdevelops/react-layout-adapter-zod';
import {
  QueryErrorResetBoundary,
  useQueryErrorResetBoundary,
} from '@tanstack/react-query';
import { CatchBoundary, useRouter } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { Spinner } from '@texivora/ui/components/spinner';
import { type ReactNode, Suspense } from 'react';
import { z } from 'zod';
import { defineResourceSurface } from '../../-layout';
import { ScreenHeaderLoading } from '../-components/header-loading';
import {
  ProjectPane,
  ProjectPaneActions,
  ProjectPaneContent,
  ProjectPaneTitle,
  ProjectPaneToolbar,
} from '../-components/pane';
import { DataPaneSkeleton } from './data/-components/skeletons';
import { PluginsPaneSkeleton } from './plugins/-components/skeletons';

export const {
  defineResourceLayout,
  createRenderState,
  createReusable,
  defineLazyDefaults,
} = defineResourceSurface({
  resources: [
    'assets',
    'data',
    'plugins',
    'theme',
    'releases',
    'domains',
    'redirects',
    'drafts',
  ],
  host: { resources: ['projects'] },
  options: {
    title: reactNode(),
    /** What the screen shows, for its loading and error messages. */
    subject: z.string(),
    actions: reactNode().optional(),
    toolbar: z.boolean().default(true),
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

/** A pane's title and actions, in the project bar, and the content below. */
export const paneState = createRenderState({
  state: 'Pane',
  props: {
    include: {
      title: 'optional',
      subject: 'optional',
      actions: 'optional',
      toolbar: 'optional',
    },
  },
  render: function PaneRender(
    { children, title, actions, toolbar },
    { composables },
  ) {
    return (
      <composables.Pane>
        {toolbar !== false && (
          <composables.Toolbar>
            <composables.Title>{title}</composables.Title>
            <composables.Actions renderIf={actions}>
              {actions}
            </composables.Actions>
          </composables.Toolbar>
        )}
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
  render: function LoadingRender({ subject }) {
    return <PaneSkeleton subject={subject} />;
  },
});

/** A screen that loads, and what it has in the project bar meanwhile. */
function PaneSkeleton({ subject }: { subject?: string | undefined }) {
  return (
    <ProjectPane>
      <ScreenHeaderLoading />
      <ProjectPaneContent>
        <PaneLoading subject={subject} />
      </ProjectPaneContent>
    </ProjectPane>
  );
}

/** What a screen, or a pane beside it, shows while its data loads. */
export function PaneLoading({ subject }: { subject: string | undefined }) {
  return (
    <p
      role='status'
      className='flex items-center gap-2 p-4 text-sm text-muted-foreground'
    >
      <Spinner /> Loading {subject}
    </p>
  );
}

/**
 * Loads the data again, refetching the queries that failed. A screen reloads
 * its route; a pane beside it passes `onRetry` to reset its own boundary.
 */
export function PaneRetry({ onRetry }: { onRetry?: () => void }) {
  const router = useRouter();
  const queries = useQueryErrorResetBoundary();

  return (
    <Button
      size='sm'
      variant='outline'
      className='cursor-pointer'
      onClick={() => {
        queries.reset();

        if (onRetry) {
          onRetry();

          return;
        }

        void router.invalidate();
      }}
    >
      Retry
    </Button>
  );
}

/** What a screen, or a pane beside it, shows when its data fails to load. */
export function PaneError({
  subject,
  onRetry,
}: {
  subject: string | undefined;
  onRetry?: () => void;
}) {
  return (
    <div role='alert' className='space-y-2 p-4 text-sm'>
      <p>Unable to load {subject}.</p>
      <PaneRetry {...(onRetry && { onRetry })} />
    </div>
  );
}

/**
 * Loading and error states for a screen shown beside the focused one, which
 * the route's own states do not cover.
 */
export function PaneBoundary({
  subject,
  children,
}: {
  subject: string;
  children: ReactNode;
}) {
  return (
    <QueryErrorResetBoundary>
      <CatchBoundary
        getResetKey={() => subject}
        errorComponent={({ reset }) => (
          <PaneError subject={subject} onRetry={reset} />
        )}
      >
        <Suspense fallback={<PaneLoading subject={subject} />}>
          {children}
        </Suspense>
      </CatchBoundary>
    </QueryErrorResetBoundary>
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
        <PaneError subject={props.subject} />
      </composables.Ref>
    );
  },
});

defineLazyDefaults({
  Loading: function PaneModuleLoading() {
    return <PaneSkeleton />;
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

const DataPane = defineResourceLayout.lazy({
  resource: 'data',
  load: () => import('./data/-utils/routing/layout'),
  // The screen's own shape, not a line of text, while its code loads.
  states: { Loading: DataPaneSkeleton },
});

const PluginsPane = defineResourceLayout.lazy({
  resource: 'plugins',
  load: () => import('./plugins/-utils/routing/layout'),
  states: { Loading: PluginsPaneSkeleton },
});

const ThemePane = defineResourceLayout.lazy({
  resource: 'theme',
  load: () => import('./-panes/theme'),
});

const ReleasesPane = defineResourceLayout.lazy({
  resource: 'releases',
  load: () => import('./-panes/releases'),
});

const DomainsPane = defineResourceLayout.lazy({
  resource: 'domains',
  load: () => import('./-panes/domains'),
});

const RedirectsPane = defineResourceLayout.lazy({
  resource: 'redirects',
  load: () => import('./-panes/redirects'),
});

const DraftsPane = defineResourceLayout.lazy({
  resource: 'drafts',
  load: () => import('./-panes/drafts'),
});

// A pane's own states are unknown until its module loads, so they are named.
const paneStates = ['Loading', 'Error'] as const;
const detailPaneStates = [
  ...paneStates,
  'Detail',
  'DetailLoading',
  'DetailError',
  'DetailNotFound',
] as const;

export const projectPaneConfig = createResourceConfig({
  assets: createResourceConfig.fromPage(AssetsPane, { states: paneStates }),
  data: createResourceConfig.fromPage(DataPane, { states: detailPaneStates }),
  plugins: createResourceConfig.fromPage(PluginsPane, {
    states: detailPaneStates,
  }),
  theme: createResourceConfig.fromPage(ThemePane, { states: paneStates }),
  releases: createResourceConfig.fromPage(ReleasesPane, { states: paneStates }),
  domains: createResourceConfig.fromPage(DomainsPane, { states: paneStates }),
  redirects: createResourceConfig.fromPage(RedirectsPane, {
    states: paneStates,
  }),
  drafts: createResourceConfig.fromPage(DraftsPane, { states: paneStates }),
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
