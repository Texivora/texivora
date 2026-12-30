import { useLocation, useParams, useSearch } from '@tanstack/react-router';
import {
  allowsActions,
  type BaseSizeClass,
  baseSizeClass,
  isAppPart,
} from '@texivora/kernel';
import { usePluginScreen } from '../-components/plugin-screen';
import { useSplit } from '../-components/split/state';
import { selectedApp, selectedWebApp } from '../-utils/parts';
import { projectScreen } from '../-utils/screens';
import { useOpenProject } from './project-access';

// Every screen fills the project's content area itself, except its overview
// and those that open over it.
const contentScreens = ['canvas', 'app', 'plugins', 'data', 'drafts'];

/** The screen of the project that is open. */
export function useProjectScreen() {
  return useLocation({ select: ({ pathname }) => projectScreen(pathname) });
}

/** What the project bar has at its end: only what the screen can use. */
export function useProjectBar() {
  const project = useOpenProject();
  // The header acts on the open app, or the first app outside one.
  const { partId, projectId = '' } = useParams({ strict: false });
  const publishing = useSearch({
    strict: false,
    select: ({ panel }) => panel === 'publish',
  });
  const screen = useProjectScreen();
  const drawn = usePluginScreen(screen);
  const { zones } = useSplit(projectId);
  const contentOpen =
    screen !== undefined && (!!drawn || contentScreens.includes(screen));
  // Pages and the theme beside another screen are drawn as the canvas is.
  const showsCanvas =
    screen === 'canvas' ||
    !!zones?.some((zone) => zone?.kind === 'page' || zone?.kind === 'theme');
  const showsPublished =
    screen !== undefined &&
    (drawn?.value.changesSites || ['canvas', 'app', 'data'].includes(screen));
  // Designers edit pages and publish; only owners change the project.
  const canPublish = project
    ? allowsActions(project.actions, 'workspace.publishSite')
    : false;
  const canEditPages = project
    ? allowsActions(project.actions, 'editor.editPages')
    : false;
  const canManage = project
    ? allowsActions(project.actions, 'workspace.manageProject')
    : false;
  const app = project && selectedApp(project.parts, partId);
  const web = project && selectedWebApp(project.parts, partId);
  const sizeBase: BaseSizeClass | undefined =
    showsCanvas && partId && app && isAppPart(app.kind)
      ? baseSizeClass(app.kind)
      : undefined;

  return {
    contentOpen,
    /** The size class the open app is designed in, to choose others beside. */
    sizeBase,
    showsScheme: showsCanvas,
    /** The app that new pages are for. */
    newPageApp: screen === 'canvas' && canEditPages ? app : undefined,
    /** The site to publish. Its key opens it from every screen. */
    publishedApp:
      canPublish && (showsPublished || publishing) ? web : undefined,
    connectedSite:
      showsPublished || !contentOpen ? project?.externalUrl : undefined,
    showsMenu: canManage,
  };
}
