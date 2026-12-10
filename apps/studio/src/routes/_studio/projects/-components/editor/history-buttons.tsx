import { Button } from '@texivora/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Redo2, Undo2 } from 'lucide-react';
import { studioKeys } from '../../../-utils/keybindings';
import { Shortcut } from './shortcut';

/** Undo and redo for the page being edited. */
export function HistoryButtons({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const buttons = [
    {
      label: 'Undo',
      icon: Undo2,
      hotkey: studioKeys.undo,
      enabled: canUndo,
      onClick: onUndo,
    },
    {
      label: 'Redo',
      icon: Redo2,
      hotkey: studioKeys.redo,
      enabled: canRedo,
      onClick: onRedo,
    },
  ];

  return (
    <div className='flex items-center'>
      {buttons.map(({ label, icon: Icon, hotkey, enabled, onClick }) => (
        <Tooltip key={label}>
          <TooltipTrigger asChild>
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              aria-label={label}
              disabled={!enabled}
              className='cursor-pointer'
              onClick={onClick}
            >
              <Icon />
            </Button>
          </TooltipTrigger>
          <TooltipContent className='flex items-center gap-2'>
            {label}
            <Shortcut hotkey={hotkey} />
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
