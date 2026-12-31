import { defineViews, lazyView } from '@texivora/plugin-sdk-react';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import { Download, Save, Shuffle, Upload } from 'lucide-react';
import { type ComponentProps, use } from 'react';
import { useThemeProposals } from '../../routes/_studio/-utils/agent-drafts';
import { ExplorerProjectContext } from '../../routes/_studio/projects/-components/explorer';
import { SplitItem } from '../../routes/_studio/projects/-components/split/split-item';
import { ThemeSkeleton } from '../../routes/_studio/projects/-components/theme/skeleton';
import { useProjectPermission } from '../../routes/_studio/projects/-hooks/project-access';
import { themeScreen } from './index';

function ThemeItem(link: { href: string; isActive: boolean }) {
  const proposals = useThemeProposals(use(ExplorerProjectContext));

  return (
    <SidebarItem label='Theme' icon='palette' {...link}>
      {proposals.length > 0 && (
        <Badge variant='info' className='ml-auto'>
          To review
        </Badge>
      )}
    </SidebarItem>
  );
}

function Menu({ projectId }: { projectId: string }) {
  return <SplitItem projectId={projectId} pane={{ kind: 'theme' }} />;
}

function DisabledButton(props: ComponentProps<typeof Button>) {
  return <Button type='button' size='sm' disabled {...props} />;
}

function LoadingActions() {
  const canEdit = useProjectPermission('theme.edit');

  return (
    canEdit && (
      <>
        <DisabledButton variant='outline'>
          <Upload />
          Import
        </DisabledButton>
        <DisabledButton variant='outline'>
          <Download />
          Export
        </DisabledButton>
        <DisabledButton variant='outline'>
          <Shuffle />
          Randomize
        </DisabledButton>
        <DisabledButton variant='ghost'>Discard</DisabledButton>
        <DisabledButton aria-label='Save theme'>
          <Save />
          Save
        </DisabledButton>
      </>
    )
  );
}

export const views = defineViews(themeScreen, {
  screen: lazyView(() => import('./screen')),
  loading: ThemeSkeleton,
  loadingActions: LoadingActions,
  item: ThemeItem,
  menu: Menu,
});
