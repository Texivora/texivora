import type { ProjectImages } from '@texivora/workspace-plugin';
import { type ReactNode, useState } from 'react';
import { assetUrl } from '../../-utils/asset-files';
import { AssetPicker } from './picker';

/** Opens the project's images from a button that a plugin draws. */
function ImagePicker({
  onPick,
  children,
}: {
  onPick: (assetId: string) => void;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <AssetPicker
      open={isOpen}
      onOpenChange={setIsOpen}
      onPick={({ assetId }) => {
        onPick(assetId);
        setIsOpen(false);
      }}
    >
      {children}
    </AssetPicker>
  );
}

/** The images of a project, for components of plugins that use some. */
export function useProjectImages(projectId: string): ProjectImages {
  return {
    imageUrl: (assetId) => assetUrl(projectId, assetId),
    imagePicker: (options) => <ImagePicker {...options} />,
  };
}
