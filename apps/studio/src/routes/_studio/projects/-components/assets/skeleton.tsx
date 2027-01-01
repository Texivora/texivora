import { Skeleton } from '@texivora/ui/components/skeleton';
import { useProjectPermission } from '../../-hooks/project-access';
import {
  AssetGrid,
  AssetLibraryArea,
  AssetTile,
  AssetTileDetails,
  AssetTileMedia,
  AssetTileUse,
} from './library';

// More than most screens show; the area clips the rest.
const tiles = Array.from({ length: 48 }, (_, tile) => `tile-${tile}`);

/** The image library while it loads. */
export function AssetsSkeleton() {
  const canEdit = useProjectPermission('editor.editImages');

  return (
    <AssetLibraryArea
      disabled
      onFiles={() => undefined}
      className='overflow-hidden'
    >
      <AssetGrid aria-hidden='true'>
        {tiles.map((tile) => (
          <AssetTile key={tile}>
            <AssetTileMedia>
              <Skeleton className='absolute inset-0 rounded-none' />
            </AssetTileMedia>
            <AssetTileDetails className='pb-1'>
              <div className='min-w-0 flex-1'>
                <div className='flex h-5 items-center'>
                  <Skeleton className='h-3.5 w-4/5' />
                </div>
                <div className='flex h-4 items-center'>
                  <Skeleton className='h-3 w-3/5' />
                </div>
              </div>
              {canEdit && <Skeleton className='size-7 shrink-0' />}
            </AssetTileDetails>
            <AssetTileUse>
              <Skeleton className='h-3 w-2/5' />
            </AssetTileUse>
          </AssetTile>
        ))}
      </AssetGrid>
    </AssetLibraryArea>
  );
}
