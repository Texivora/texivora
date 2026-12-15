import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { ImageIcon, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  AssetDeletion,
  AssetDropZone,
  AssetGrid,
  AssetTile,
  AssetUploadButton,
  useAssetUpload,
} from '../../-components/assets/library';
import { useCanManageProject } from '../../-hooks/project-access';
import { assetRule, assetUrl, formatBytes } from '../../-utils/asset-files';
import { assetsQueryOptions, type ProjectAsset } from '../../-utils/assets';
import {
  defineResourceLayout,
  errorState,
  loadingState,
  PaneEmpty,
  paneState,
} from '../-layout';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

function emptyDescription(canManage: boolean) {
  if (canManage) {
    return `Upload or drop a ${assetRule}. Every app in this project can use it.`;
  }

  return 'The project’s owners have not uploaded any images.';
}

/** The images, or what to do while there are none. */
function AssetLibrary({
  onDelete,
}: {
  onDelete: (asset: ProjectAsset) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const { data: assets } = useSuspenseQuery(assetsQueryOptions(projectId));
  const canManage = useCanManageProject();

  if (assets.length === 0) {
    return (
      <PaneEmpty
        icon={<ImageIcon />}
        title='No images yet'
        description={emptyDescription(canManage)}
      />
    );
  }

  return (
    <AssetGrid aria-label='Images'>
      {assets.map((asset) => (
        <AssetTile
          key={asset.id}
          src={assetUrl(projectId, asset.id)}
          name={asset.name}
        >
          <div className='flex items-center gap-1 p-2'>
            <div className='min-w-0 flex-1'>
              <p className='truncate text-sm font-medium'>{asset.name}</p>
              <p className='text-xs text-muted-foreground'>
                {asset.width} × {asset.height} · {formatBytes(asset.size)}
              </p>
            </div>
            {canManage && (
              <Button
                variant='ghost'
                size='icon'
                className='size-7 shrink-0'
                aria-label={`Delete ${asset.name}`}
                onClick={() => onDelete(asset)}
              >
                <Trash2 />
              </Button>
            )}
          </div>
        </AssetTile>
      ))}
    </AssetGrid>
  );
}

/** The project's image library, shared by all of its apps. */
const assetsState = paneState.createRenderState({
  state: 'default',
  render: function AssetsPage(props, { composables }) {
    const canManage = useCanManageProject();
    const { uploadFiles, pending } = useAssetUpload();
    const [deleting, setDeleting] = useState<ProjectAsset>();

    return (
      <composables.Ref
        {...props}
        actions={
          canManage && (
            <AssetUploadButton
              pending={pending}
              onFiles={(files) => void uploadFiles(files)}
            />
          )
        }
      >
        <AssetDropZone
          className='flex min-h-0 flex-1 flex-col overflow-auto p-4'
          disabled={!canManage || pending}
          onFiles={(files) => void uploadFiles(files)}
        >
          <AssetLibrary onDelete={setDeleting} />
        </AssetDropZone>
        <AssetDeletion
          asset={deleting}
          onOpenChange={(open) => {
            if (!open) {
              setDeleting(undefined);
            }
          }}
        />
      </composables.Ref>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...assetsState,
    ...loadingState,
    ...errorState,
  },
});

export const AssetsPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'assets',
  name: 'AssetsPane',
  title: 'Assets',
  subject: 'images',
});
