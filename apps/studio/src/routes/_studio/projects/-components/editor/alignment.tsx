import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import { studioKeys } from '../../../-utils/keybindings';
import type { ArrangeAction } from '../../-utils/alignment';
import { Shortcut } from './shortcut';
import { ToolButton } from './tool-button';

/**
 * Aligns the selection: one element to its parent, several to each other.
 * Distributing needs at least three elements.
 */
export function AlignmentBar({
  role = 'toolbar',
  'aria-label': label = 'Alignment',
  className,
  count,
  disabled,
  onAction,
  ...props
}: ComponentProps<'div'> & {
  /** How many selected elements can move. */
  count: number;
  disabled: boolean;
  onAction: (action: ArrangeAction) => void;
}) {
  return (
    <div
      role={role}
      aria-label={label}
      className={cn('flex items-center justify-between gap-0.5', className)}
      {...props}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolButton
            aria-label='Align left'
            disabled={disabled || count === 0}
            onClick={() => onAction('align-left')}
          >
            <AlignStartVertical />
          </ToolButton>
        </TooltipTrigger>
        <TooltipContent>
          Align left
          <Shortcut hotkey={studioKeys.alignLeft} />
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolButton
            aria-label='Align horizontal centers'
            disabled={disabled || count === 0}
            onClick={() => onAction('align-center')}
          >
            <AlignCenterVertical />
          </ToolButton>
        </TooltipTrigger>
        <TooltipContent>
          Align horizontal centers
          <Shortcut hotkey={studioKeys.alignCenter} />
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolButton
            aria-label='Align right'
            disabled={disabled || count === 0}
            onClick={() => onAction('align-right')}
          >
            <AlignEndVertical />
          </ToolButton>
        </TooltipTrigger>
        <TooltipContent>
          Align right
          <Shortcut hotkey={studioKeys.alignRight} />
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolButton
            aria-label='Align top'
            disabled={disabled || count === 0}
            onClick={() => onAction('align-top')}
          >
            <AlignStartHorizontal />
          </ToolButton>
        </TooltipTrigger>
        <TooltipContent>
          Align top
          <Shortcut hotkey={studioKeys.alignTop} />
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolButton
            aria-label='Align vertical centers'
            disabled={disabled || count === 0}
            onClick={() => onAction('align-middle')}
          >
            <AlignCenterHorizontal />
          </ToolButton>
        </TooltipTrigger>
        <TooltipContent>
          Align vertical centers
          <Shortcut hotkey={studioKeys.alignMiddle} />
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolButton
            aria-label='Align bottom'
            disabled={disabled || count === 0}
            onClick={() => onAction('align-bottom')}
          >
            <AlignEndHorizontal />
          </ToolButton>
        </TooltipTrigger>
        <TooltipContent>
          Align bottom
          <Shortcut hotkey={studioKeys.alignBottom} />
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolButton
            aria-label='Distribute horizontally'
            disabled={disabled || count < 3}
            onClick={() => onAction('distribute-horizontal')}
          >
            <AlignHorizontalDistributeCenter />
          </ToolButton>
        </TooltipTrigger>
        <TooltipContent>
          Distribute horizontally
          <Shortcut hotkey={studioKeys.distributeHorizontal} />
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <ToolButton
            aria-label='Distribute vertically'
            disabled={disabled || count < 3}
            onClick={() => onAction('distribute-vertical')}
          >
            <AlignVerticalDistributeCenter />
          </ToolButton>
        </TooltipTrigger>
        <TooltipContent>
          Distribute vertically
          <Shortcut hotkey={studioKeys.distributeVertical} />
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
