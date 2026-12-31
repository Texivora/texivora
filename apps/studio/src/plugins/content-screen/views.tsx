import { contentEditors } from '@texivora/kernel';
import { defineViews, lazyView } from '@texivora/plugin-sdk-react';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { use } from 'react';
import { ExplorerProjectContext } from '../../routes/_studio/projects/-components/explorer';
import { usePermissionIn } from '../../routes/_studio/projects/-hooks/project-access';
import { contentScreen } from './index';
import { ContentSkeleton } from './layout';
import { PageLinks } from './page-links';

function ContentItem(link: { href: string; isActive: boolean }) {
  const canEdit = usePermissionIn(use(ExplorerProjectContext), contentEditors);

  return canEdit && <SidebarItem label='Content' icon='text' {...link} />;
}

export const views = defineViews(contentScreen, {
  screen: lazyView(() => import('./screen')),
  loading: ContentSkeleton,
  item: ContentItem,
  pages: PageLinks,
});
