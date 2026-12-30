import { defineViews } from '@texivora/plugin-sdk-react';
import { lazy } from 'react';
import { AssetUploadButton } from '../../routes/_studio/projects/-components/assets/library';
import { AssetsSkeleton } from '../../routes/_studio/projects/-components/assets/skeleton';
import { useProjectPermission } from '../../routes/_studio/projects/-hooks/project-access';
import { assetsScreen } from './index';

function LoadingActions() {
  const canEditImages = useProjectPermission('editor.editImages');

  return (
    canEditImages && (
      <AssetUploadButton disabled pending={false} onFiles={() => undefined} />
    )
  );
}

export const views = defineViews(assetsScreen, {
  screen: lazy(() => import('./screen')),
  loading: AssetsSkeleton,
  loadingActions: LoadingActions,
});
