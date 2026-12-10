import { type ShapeOperation, shapeOperation } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import type { ShapeAction } from '../../-utils/shapes';
import { shapeLabels } from '../../-utils/shapes';
import { shapeIcons } from './node-icons';

const descriptions: Record<ShapeOperation, string> = {
  union: 'Join the shapes into one',
  subtract: 'Cut the shapes above from the bottom one',
  intersect: 'Keep only where the shapes overlap',
  exclude: 'Keep only where the shapes do not overlap',
};

/** Combines two or more selected shapes into one outline. */
export function ShapeBar({
  disabled,
  onAction,
}: {
  disabled: boolean;
  onAction: (action: ShapeAction) => void;
}) {
  return (
    <div
      role='toolbar'
      aria-label='Combine shapes'
      className='flex items-center gap-0.5'
    >
      {shapeOperation.options.map((operation) => {
        const Icon = shapeIcons[operation];

        return (
          <Tooltip key={operation}>
            <TooltipTrigger asChild>
              <Button
                type='button'
                variant='ghost'
                size='icon-sm'
                aria-label={`${shapeLabels[operation]} selection`}
                disabled={disabled}
                className='cursor-pointer'
                onClick={() => onAction(`shape-${operation}`)}
              >
                <Icon />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{descriptions[operation]}</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
