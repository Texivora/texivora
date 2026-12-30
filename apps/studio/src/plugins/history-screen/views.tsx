import { historyReaders } from '@texivora/kernel';
import { defineViews } from '@texivora/plugin-sdk-react';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { lazy, use } from 'react';
import { ExplorerProjectContext } from '../../routes/_studio/projects/-components/explorer';
import { usePermissionIn } from '../../routes/_studio/projects/-hooks/project-access';
import { historyScreen } from './index';
import { HistorySkeleton } from './list';

function HistoryItem(link: { href: string; isActive: boolean }) {
  const canRead = usePermissionIn(use(ExplorerProjectContext), historyReaders);

  return canRead && <SidebarItem label='History' icon='clock' {...link} />;
}

export const views = defineViews(historyScreen, {
  screen: lazy(() => import('./screen')),
  loading: HistorySkeleton,
  item: HistoryItem,
});
