import type { IconNode } from '@texivora/kernel';
import { CircleHelp } from 'lucide-react';
import { useIconDrawing } from '../../../-hooks/icon-drawing';
import { iconTitle } from '../../../-utils/icon-names';
import { PackIcon } from '../../icons/drawing';

/**
 * An icon as the canvas shows it. One whose pack was removed shows a
 * placeholder, since publishing will refuse it.
 */
export function CanvasIcon({ node }: { node: IconNode }) {
  const { drawing, missing } = useIconDrawing(node.icon);

  if (missing) {
    return (
      <CircleHelp
        data-missing-icon
        role='img'
        aria-label={`Icon not found: ${iconTitle(node.icon.name)}`}
        className='pointer-events-none size-full text-destructive'
      />
    );
  }

  return (
    drawing && (
      <PackIcon
        icon={drawing}
        label={node.label}
        className='pointer-events-none block size-full'
      />
    )
  );
}
