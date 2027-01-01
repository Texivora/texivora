import { defineViews, lazyView } from '@texivora/plugin-sdk-react';
import { AssetUploadButton } from '../../routes/_studio/projects/-components/assets/library';
import { AssetsSkeleton } from '../../routes/_studio/projects/-components/assets/skeleton';
import { useProjectPermission } from '../../routes/_studio/projects/-hooks/project-access';
import { assetsScreen } from './index';
import { AssetsViewOptions } from './view-options';

function LoadingActions() {
  const canEditImages = useProjectPermission('editor.editImages');

  return (
    <>
      <AssetsViewOptions />
      {canEditImages && (
        <AssetUploadButton disabled pending={false} onFiles={() => undefined} />
      )}
    </>
  );
}

export const views = defineViews(assetsScreen, {
  screen: lazyView(() => import('./screen')),
  loading: AssetsSkeleton,
  loadingActions: LoadingActions,
});
