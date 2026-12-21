import { getRouteApi } from '@tanstack/react-router';
import type { ImageNode } from '@texivora/kernel';
import { imageStyle } from '@texivora/page-renderer';
import { ImageIcon, ImageOff } from 'lucide-react';
import { useState } from 'react';
import { assetUrl } from '../../../-utils/asset-files';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * A library image as the canvas shows it, clipped to the element's rounded
 * corners. The element itself does not clip, so its selection handles can
 * reach past its edges. An image the library no longer has shows a
 * placeholder, since publishing will refuse it.
 */
export function CanvasImage({ node }: { node: ImageNode }) {
  const { projectId } = projectRoute.useParams();
  const [failed, setFailed] = useState<string>();

  // A linked image shows its field's image, which a row may not have.
  if (!node.assetId) {
    return (
      <div
        data-missing-image
        className='pointer-events-none flex size-full flex-col items-center justify-center gap-1 overflow-hidden rounded-[inherit] bg-muted p-2 text-center text-xs text-muted-foreground'
      >
        <ImageIcon className='size-5' />
        {node.name ?? 'Image'}
      </div>
    );
  }

  if (failed === node.assetId) {
    return (
      <div
        data-missing-image
        className='pointer-events-none flex size-full flex-col items-center justify-center gap-1 overflow-hidden rounded-[inherit] bg-muted p-2 text-center text-xs text-muted-foreground'
      >
        <ImageOff className='size-5' />
        Image not found
      </div>
    );
  }

  return (
    <div className='pointer-events-none size-full overflow-hidden rounded-[inherit]'>
      <img
        src={assetUrl(projectId, node.assetId)}
        alt={node.alt}
        draggable={false}
        style={imageStyle(node.fit)}
        onError={() => setFailed(node.assetId)}
      />
    </div>
  );
}
