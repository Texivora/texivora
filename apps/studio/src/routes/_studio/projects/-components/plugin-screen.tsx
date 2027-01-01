import {
  Link,
  useLocation,
  useMatches,
  useNavigate,
  useParams,
  useRouter,
  useSearch,
} from '@tanstack/react-router';
import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import {
  type ScreenLoadingProps,
  type ScreenProps,
  tabs,
} from '@texivora/tabs-plugin';
import {
  ScreenActions,
  ScreenActionsContext,
} from '@texivora/tabs-plugin/react';
import { type ReactNode, useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSiteOrigin } from '../-hooks/site-address';
import { useSiteApp } from '../-hooks/site-app';
import { ProjectPaneActions, ProjectPaneTitle } from './pane';
import { defaultState, defineResourceLayout } from './pane-layout';

const { createResourceLayout } = defineResourceLayout({
  render: { ...defaultState },
});

const PluginScreenFrame = createResourceLayout({
  hostedBy: 'projects',
  resource: 'screens',
  name: 'PluginScreenFrame',
  title: 'Screen',
  subject: 'this screen',
});

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /** The screen of a plugin that this route shows, if its path has no name of one. */
    screen?: string;
  }
}

/** A screen of a project that a plugin draws. */
export type PluginScreen = NonNullable<ReturnType<typeof usePluginScreen>>;

/** The screen with this key, unless Studio still draws it itself. */
export function usePluginScreen(screen: string | undefined) {
  return useContributions(tabs, 'screens').find(
    ({ key, value }) => key === screen && value.view,
  );
}

function useOpenScreen() {
  const { projectId = '', screen } = useParams({ strict: false });
  const own = useMatches({
    select: (matches) =>
      matches.findLast(({ staticData }) => staticData.screen)?.staticData
        .screen,
  });

  return { projectId, screen: usePluginScreen(own ?? screen) };
}

/** Its buttons in the project bar, which do nothing yet. */
function LoadingActions({
  screen: { plugin, value },
}: {
  screen: PluginScreen;
}) {
  const { projectId = '' } = useParams({ strict: false });
  const location = useScreenLocation();

  return (
    value.loadingActions && (
      <PluginView
        plugin={plugin}
        view={value.loadingActions}
        props={{ projectId, ...location }}
      />
    )
  );
}

function Title({ screen: { value } }: { screen: PluginScreen }) {
  return (
    <ProjectPaneTitle className='pr-2 pl-1'>{value.title}</ProjectPaneTitle>
  );
}

/** What such a screen has in the project bar while it loads. */
export function PluginScreenHeaderLoading({
  screen,
}: {
  screen: PluginScreen;
}) {
  return (
    <>
      <Title screen={screen} />
      {screen.value.loadingActions && (
        <ProjectPaneActions>
          <LoadingActions screen={screen} />
        </ProjectPaneActions>
      )}
    </>
  );
}

/** What is below its title until the plugin has drawn it. */
export function PluginScreenLoading() {
  const { projectId, screen } = useOpenScreen();
  const location = useScreenLocation();

  if (!screen) {
    return null;
  }

  const { plugin, value } = screen;

  return (
    <>
      <ScreenActions>
        <LoadingActions screen={screen} />
      </ScreenActions>
      <div
        role='status'
        aria-label={`Loading ${value.title}`}
        className='flex min-h-0 flex-1 flex-col'
      >
        {value.loading && (
          <PluginView
            plugin={plugin}
            view={value.loading}
            props={{ projectId, ...location }}
          />
        )}
      </div>
    </>
  );
}

function ScreenPane({ children }: { children: ReactNode }) {
  const { screen } = useOpenScreen();
  const [actionTarget, setActionTarget] = useState<HTMLDivElement | null>(null);
  const renderActions = useCallback(
    (actions: ReactNode) => actionTarget && createPortal(actions, actionTarget),
    [actionTarget],
  );

  return (
    <PluginScreenFrame
      title={screen?.value.title ?? 'Screen'}
      actions={<div ref={setActionTarget} className='contents' />}
    >
      <ScreenActionsContext value={renderActions}>
        {children}
      </ScreenActionsContext>
    </PluginScreenFrame>
  );
}

/** In place of a screen, as an address can lead to one that is off. */
export function PluginIsOff() {
  return (
    <p className='p-4 text-sm'>
      The plugin with this screen is turned off.{' '}
      <Link to='/recovery' className='underline underline-offset-4'>
        See why
      </Link>
    </p>
  );
}

/** The whole screen, before Studio has what it needs to draw it. */
export function PluginScreenSkeleton() {
  return (
    <ScreenPane>
      <PluginScreenLoading />
    </ScreenPane>
  );
}

function useScreenLocation(): Omit<ScreenLoadingProps, 'projectId'> {
  const opened = useSearch({
    strict: false,
    select: (search) => search.opened,
  });
  const router = useRouter();
  // Another one after each step, as the rest of the address can have changed.
  const { search, pathname } = useLocation();
  const addressOf = useCallback(
    (next?: string) =>
      router.buildLocation({
        to: pathname,
        search: { ...search, opened: next },
      }).href,
    [router, pathname, search],
  );

  return { opened, addressOf };
}

/** What Studio gives a screen. What is open in one is in the address. */
function useScreenProps(): ScreenProps {
  const { projectId, partId } = useSiteApp();
  const site = useSiteOrigin(projectId, partId) ?? undefined;
  const location = useScreenLocation();
  const navigate = useNavigate();
  const onOpen = useCallback(
    (next?: string) => {
      void navigate({
        to: '.',
        search: (previous) => ({ ...previous, opened: next }),
      });
    },
    [navigate],
  );

  return { projectId, site, onOpen, ...location };
}

export function PluginScreenPage() {
  const { projectId, screen } = useOpenScreen();
  const props = useScreenProps();

  return (
    <ScreenPane>
      {screen?.value.view ? (
        <PluginView
          // Another screen or project has nothing of this one.
          key={`${projectId}/${screen.id}`}
          plugin={screen.plugin}
          view={screen.value.view}
          props={props}
          loading={<PluginScreenLoading />}
          failed={
            <p role='alert' className='p-4 text-sm'>
              This screen can’t be shown right now.
            </p>
          }
        />
      ) : (
        <PluginIsOff />
      )}
    </ScreenPane>
  );
}
