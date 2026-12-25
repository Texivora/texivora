import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import type { ComponentProps } from 'react';
import { Shortcut } from '../shortcut';
import { ToolButton } from '../tool-button';

/** Undo or redo in Studio's header, with its keys in a tooltip. */
export function HistoryButton({
  label,
  hotkey,
  ...props
}: Omit<ComponentProps<typeof ToolButton>, 'aria-label'> & {
  label: string;
  hotkey: ComponentProps<typeof Shortcut>['hotkey'];
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <ToolButton size='icon-sm' aria-label={label} {...props} />
      </TooltipTrigger>
      <TooltipContent className='flex items-center gap-2'>
        {label}
        <Shortcut hotkey={hotkey} />
      </TooltipContent>
    </Tooltip>
  );
}
