import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { type ComponentProps, type ReactNode, useState } from 'react';
import { useProjectPermission } from '../../-hooks/project-access';
import {
  assetDragType,
  assetRule,
  assetUrl,
  type DraggedAsset,
} from '../../-utils/asset-files';
import {
  type AssetView,
  noMatchText,
  viewAssets,
} from '../../-utils/asset-view';
import { assetsQueryOptions, type ProjectAsset } from '../../-utils/assets';
import { AssetGrid, AssetUploadButton, useAssetUpload } from './library';
import { AssetViewOptions } from './view-options';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

// Two rows. How many there are is not known, and more would cover the page.
const tiles = Array.from({ length: 6 }, (_, tile) => `tile-${tile}`);

/** The library's images, smaller than on the Assets screen. */
function PickerGrid(
  props: Omit<ComponentProps<typeof AssetGrid>, 'className'>,
) {
  return (
    <AssetGrid
      className='grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-2'
      {...props}
    />
  );
}

function placed(
  asset: Pick<ProjectAsset, 'id' | 'name' | 'width' | 'height'>,
): DraggedAsset {
  return {
    assetId: asset.id,
    name: asset.name,
    width: asset.width,
    height: asset.height,
  };
}

/** The images to choose from, or why there are none. */
function PickerImages({
  view,
  onPick,
}: {
  view: AssetView;
  onPick: (asset: DraggedAsset) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const assets = useQuery(assetsQueryOptions(projectId));
  const canUpload = useProjectPermission('editor.editImages');

  if (assets.isPending) {
    return (
      <div role='status' aria-label='Loading images'>
        <PickerGrid aria-hidden='true'>
          {tiles.map((tile) => (
            <li key={tile}>
              <Skeleton className='aspect-square size-full' />
            </li>
          ))}
        </PickerGrid>
      </div>
    );
  }

  if (assets.isError) {
    return (
      <p role='alert' className='text-sm'>
        Unable to load the images.
      </p>
    );
  }

  if (assets.data.length === 0) {
    return (
      <PickerNote>
        No images yet.
        {canUpload && ` Upload a ${assetRule}, or drop one on the page.`}
      </PickerNote>
    );
  }

  const shown = viewAssets(assets.data, view);

  if (shown.length === 0) {
    return <PickerNote>{noMatchText(view)}</PickerNote>;
  }

  return (
    <PickerGrid aria-label='Library images'>
      {shown.map((asset) => (
        <li key={asset.id}>
          <Button
            type='button'
            variant='outline'
            title={asset.name}
            aria-label={asset.name}
            className='aspect-square size-full cursor-grab overflow-hidden bg-[repeating-conic-gradient(var(--color-muted)_0_25%,transparent_0_50%)] bg-size-[12px_12px] p-1'
            draggable
            onDragStart={(event) => {
              // The layer drag and drop on the window would cancel a drag it
              // doesn't know; the canvas takes this one.
              event.stopPropagation();
              event.dataTransfer.effectAllowed = 'copy';
              event.dataTransfer.setData(
                assetDragType,
                JSON.stringify(placed(asset)),
              );
            }}
            onClick={() => onPick(placed(asset))}
          >
            <img
              src={assetUrl(projectId, asset.id)}
              alt=''
              loading='lazy'
              draggable={false}
              className='max-h-full max-w-full object-contain'
            />
          </Button>
        </li>
      ))}
    </PickerGrid>
  );
}

function PickerNote(props: Omit<ComponentProps<'p'>, 'className'>) {
  return (
    <p
      className='py-6 text-center text-sm text-balance text-muted-foreground'
      {...props}
    />
  );
}

/**
 * Chooses an image from the project's library, or uploads new ones and
 * chooses the first. Images can also be dragged from it onto a page. Its filter
 * and order stay out of the address, which is that of the page around it.
 */
export function AssetPicker({
  open,
  onOpenChange,
  onPick,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (asset: DraggedAsset) => void;
  /** The button that opens it. */
  children: ReactNode;
}) {
  const canUpload = useProjectPermission('editor.editImages');
  const { uploadFiles, pending } = useAssetUpload();
  const [view, setView] = useState<AssetView>({});

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        aria-label='Image library'
        className='flex max-h-[28rem] w-80 flex-col gap-3 p-3'
        side='top'
      >
        <div className='flex items-center gap-2'>
          <p className='mr-auto text-sm font-semibold'>Images</p>
          {canUpload && (
            <AssetUploadButton
              pending={pending}
              onFiles={(files) =>
                void uploadFiles(files).then((added) => {
                  const [first] = added;

                  if (first) {
                    onPick(placed(first));
                  }
                })
              }
            />
          )}
        </div>
        <div className='flex items-center gap-2'>
          <AssetViewOptions
            view={view}
            onChange={(change) =>
              setView((previous) => ({ ...previous, ...change }))
            }
          />
        </div>
        <div className='min-h-0 flex-1 overflow-auto'>
          <PickerImages view={view} onPick={onPick} />
        </div>
      </PopoverContent>
    </Popover>
  );
}
