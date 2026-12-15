import { getRouteApi } from '@tanstack/react-router';
import type { ImageNode } from '@texivora/kernel';
import { imageStyle } from '@texivora/page-renderer';
import { ImageOff } from 'lucide-react';
import { useState } from 'react';
import { assetUrl } from '../../../-utils/asset-files';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * A library image as the canvas shows it. An image the library no longer
 * has shows a placeholder, since publishing will refuse it.
 */
export function CanvasImage({ node }: { node: ImageNode }) {
  const { projectId } = projectRoute.useParams();
  const [failed, setFailed] = useState<string>();

  if (failed === node.assetId) {
    return (
      <div
        data-missing-image
        className='pointer-events-none flex size-full flex-col items-center justify-center gap-1 bg-muted p-2 text-center text-xs text-muted-foreground'
      >
        <ImageOff className='size-5' />
        Image not found
      </div>
    );
  }

  return (
    <img
      src={assetUrl(projectId, node.assetId)}
      alt={node.alt}
      draggable={false}
      className='pointer-events-none'
      style={imageStyle(node.fit)}
      onError={() => setFailed(node.assetId)}
    />
  );
}
