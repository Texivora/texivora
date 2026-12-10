import type { HotkeyChord } from '@tanstack/react-hotkeys';
import { Button } from '@texivora/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  type LucideIcon,
} from 'lucide-react';
import { studioKeys } from '../../../-utils/keybindings';
import type { ArrangeAction } from '../../-utils/alignment';
import { Shortcut } from './shortcut';

type ArrangeButton = {
  action: ArrangeAction;
  label: string;
  icon: LucideIcon;
  hotkey: HotkeyChord;
};

const alignments: ArrangeButton[] = [
  {
    action: 'align-left',
    label: 'Align left',
    icon: AlignStartVertical,
    hotkey: studioKeys.alignLeft,
  },
  {
    action: 'align-center',
    label: 'Align horizontal centers',
    icon: AlignCenterVertical,
    hotkey: studioKeys.alignCenter,
  },
  {
    action: 'align-right',
    label: 'Align right',
    icon: AlignEndVertical,
    hotkey: studioKeys.alignRight,
  },
  {
    action: 'align-top',
    label: 'Align top',
    icon: AlignStartHorizontal,
    hotkey: studioKeys.alignTop,
  },
  {
    action: 'align-middle',
    label: 'Align vertical centers',
    icon: AlignCenterHorizontal,
    hotkey: studioKeys.alignMiddle,
  },
  {
    action: 'align-bottom',
    label: 'Align bottom',
    icon: AlignEndHorizontal,
    hotkey: studioKeys.alignBottom,
  },
];

const distributions: ArrangeButton[] = [
  {
    action: 'distribute-horizontal',
    label: 'Distribute horizontally',
    icon: AlignHorizontalDistributeCenter,
    hotkey: studioKeys.distributeHorizontal,
  },
  {
    action: 'distribute-vertical',
    label: 'Distribute vertically',
    icon: AlignVerticalDistributeCenter,
    hotkey: studioKeys.distributeVertical,
  },
];

/**
 * Aligns the selection: one element to its parent, several to each other.
 * Distributing needs at least three elements.
 */
export function AlignmentBar({
  count,
  disabled,
  onAction,
}: {
  /** How many selected elements can move. */
  count: number;
  disabled: boolean;
  onAction: (action: ArrangeAction) => void;
}) {
  return (
    <div
      role='toolbar'
      aria-label='Alignment'
      className='flex items-center justify-between gap-0.5'
    >
      {[...alignments, ...distributions].map((item) => (
        <Tooltip key={item.action}>
          <TooltipTrigger asChild>
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              aria-label={item.label}
              disabled={
                disabled ||
                count === 0 ||
                (item.action.startsWith('distribute') && count < 3)
              }
              className='cursor-pointer'
              onClick={() => onAction(item.action)}
            >
              <item.icon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {item.label}
            <Shortcut hotkey={item.hotkey} />
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
