import { activityScreen } from './activity-screen';
import { assetsScreen } from './assets-screen';
import { branding } from './branding';
import { canvasTools } from './canvas-tools';
import { contentScreen } from './content-screen';
import { dataScreen } from './data-screen';
import { inspectorSections } from './inspector-sections';
import { notificationList } from './notification-list';
import { projectScreens } from './project-screens';
import { projects } from './projects';
import { recent } from './recent';
import { settingsPages } from './settings-pages';
import { themeScreen } from './theme-screen';
import { workspaces } from './workspaces';

/**
 * What Studio still draws itself, without the code that does. The layout is
 * not here, as nothing would show the others without it.
 */
export const studioFeatures = [
  assetsScreen,
  branding,
  canvasTools,
  contentScreen,
  dataScreen,
  activityScreen,
  inspectorSections,
  notificationList,
  projectScreens,
  projects,
  recent,
  settingsPages,
  themeScreen,
  workspaces,
] as const;
