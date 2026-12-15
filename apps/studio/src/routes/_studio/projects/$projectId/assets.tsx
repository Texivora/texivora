import { useQuery } from '@tanstack/react-query';
import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { Spinner } from '@texivora/ui/components/spinner';
import { ImageIcon, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { applicationQueryOptions } from '../../-utils/queries';
import {
  AssetDeletion,
  AssetDropZone,
  AssetGrid,
  AssetTile,
  AssetUploadButton,
  useAssetUpload,
} from '../-components/assets/library';
import { assetRule, assetUrl, formatBytes } from '../-utils/asset-files';
import { assetsQueryOptions, type ProjectAsset } from '../-utils/assets';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export const Route = createFileRoute('/_studio/projects/$projectId/assets')({
  loader: ({ context, params }) =>
    context.queryClient
      .ensureQueryData(assetsQueryOptions(params.projectId))
      .catch(() => undefined),
  component: Assets,
});

/** The project's image library, shared by all of its apps. */
function Assets() {
  const { projectId } = Route.useParams();
  const { workspaces } = projectRoute.useLoaderData();
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);
  // Owners upload and delete; people it is shared with see the images.
  const canManage = workspaces.some(
    (workspace) => workspace.id === project?.workspaceId,
  );
  const assets = useQuery(assetsQueryOptions(projectId));
  const [deleting, setDeleting] = useState<ProjectAsset>();
  const { uploadFiles, pending } = useAssetUpload(projectId);

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <div className='flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2'>
        <h1 className='mr-auto text-sm font-semibold'>Assets</h1>
        {canManage && (
          <AssetUploadButton
            pending={pending}
            onFiles={(files) => void uploadFiles(files)}
          />
        )}
      </div>
      <AssetDropZone
        className='flex min-h-0 flex-1 flex-col overflow-auto p-4'
        disabled={!canManage || pending}
        onFiles={(files) => void uploadFiles(files)}
      >
        {assets.isPending ? (
          <p className='flex items-center gap-2 text-sm text-muted-foreground'>
            <Spinner /> Loading images
          </p>
        ) : assets.isError ? (
          <div role='alert' className='space-y-2 text-sm'>
            <p>Unable to load the images.</p>
            <Button
              size='sm'
              variant='outline'
              onClick={() => void assets.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : assets.data.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant='icon'>
                <ImageIcon />
              </EmptyMedia>
              <EmptyTitle>No images yet</EmptyTitle>
              <EmptyDescription>
                {canManage
                  ? `Upload or drop a ${assetRule}. Every app in this project can use it.`
                  : 'The project’s owners have not uploaded any images.'}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <AssetGrid aria-label='Images'>
            {assets.data.map((asset) => (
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
                      onClick={() => setDeleting(asset)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </AssetTile>
            ))}
          </AssetGrid>
        )}
      </AssetDropZone>
      <AssetDeletion
        projectId={projectId}
        asset={deleting}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(undefined);
          }
        }}
      />
    </div>
  );
}
