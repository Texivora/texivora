import { activityReaders } from '@texivora/kernel';
import { defineViews, lazyView } from '@texivora/plugin-sdk-react';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { use } from 'react';
import { ExplorerProjectContext } from '../../routes/_studio/projects/-components/explorer';
import { usePermissionIn } from '../../routes/_studio/projects/-hooks/project-access';
import { activityScreen } from './index';
import { ActivityLoading } from './list';

function ActivityItem(link: { href: string; isActive: boolean }) {
  const canRead = usePermissionIn(use(ExplorerProjectContext), activityReaders);

  return canRead && <SidebarItem label='Activity' icon='clock' {...link} />;
}

export const views = defineViews(activityScreen, {
  screen: lazyView(() => import('./screen')),
  loading: ActivityLoading,
  item: ActivityItem,
});
