import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import {
  SquaresExclude,
  SquaresIntersect,
  SquaresSubtract,
  SquaresUnite,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import type { ShapeAction } from '../../-utils/shapes';
import { ToolButton } from './tool-button';

/** Combines two or more selected shapes into one outline. */
export function ShapeBar({
  role = 'toolbar',
  'aria-label': label = 'Combine shapes',
  className,
  disabled,
  onAction,
  ...props
}: ComponentProps<'div'> & {
  disabled: boolean;
  onAction: (action: ShapeAction) => void;
}) {
  return (
    <div
      role={role}
      aria-label={label}
      className={cn('flex items-center gap-0.5', className)}
      {...props}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolButton
            size='icon-sm'
            aria-label='Union selection'
            disabled={disabled}
            onClick={() => onAction('shape-union')}
          >
            <SquaresUnite />
          </ToolButton>
        </TooltipTrigger>
        <TooltipContent>Join the shapes into one</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolButton
            size='icon-sm'
            aria-label='Subtract selection'
            disabled={disabled}
            onClick={() => onAction('shape-subtract')}
          >
            <SquaresSubtract />
          </ToolButton>
        </TooltipTrigger>
        <TooltipContent>
          Cut the shapes above from the bottom one
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolButton
            size='icon-sm'
            aria-label='Intersect selection'
            disabled={disabled}
            onClick={() => onAction('shape-intersect')}
          >
            <SquaresIntersect />
          </ToolButton>
        </TooltipTrigger>
        <TooltipContent>Keep only where the shapes overlap</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolButton
            size='icon-sm'
            aria-label='Exclude selection'
            disabled={disabled}
            onClick={() => onAction('shape-exclude')}
          >
            <SquaresExclude />
          </ToolButton>
        </TooltipTrigger>
        <TooltipContent>
          Keep only where the shapes do not overlap
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
