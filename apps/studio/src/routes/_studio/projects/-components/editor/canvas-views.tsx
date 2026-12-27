import {
  RadioGroup,
  RadioGroupItem,
} from '@texivora/ui/components/radio-group';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Columns2, File, Grid2X2 } from 'lucide-react';
import { studioKeys } from '../../../-utils/keybindings';
import { Shortcut } from './shortcut';

const views = [
  {
    value: 'page' as const,
    label: 'Page',
    icon: File,
    hotkey: studioKeys.pageView,
  },
  {
    value: 'overview' as const,
    label: 'Overview',
    icon: Grid2X2,
    hotkey: studioKeys.overviewView,
  },
  {
    value: 'split' as const,
    label: 'Split view',
    icon: Columns2,
    hotkey: studioKeys.splitView,
  },
];

/** Switches the canvas between one page, all of them and two side by side. */
export function CanvasViews({
  value,
  splits,
  disabled = false,
  onChange,
}: {
  value: (typeof views)[number]['value'];
  /** Whether there is a page to split the canvas with. */
  splits: boolean;
  disabled?: boolean;
  onChange?: (value: (typeof views)[number]['value']) => void;
}) {
  return (
    <RadioGroup
      aria-label='Canvas view'
      value={value}
      disabled={disabled}
      className='flex-nowrap gap-0.5 rounded-lg bg-muted p-0.5'
      onValueChange={(next) => {
        const view = views.find((item) => item.value === next);

        if (view) {
          onChange?.(view.value);
        }
      }}
    >
      {views.map(({ value, label, icon: Icon, hotkey }) => (
        <Tooltip key={value}>
          <TooltipTrigger asChild>
            <RadioGroupItem
              value={value}
              disabled={disabled || (value === 'split' && !splits)}
              aria-label={label}
              title={label}
              className='flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 aria-checked:bg-background aria-checked:text-foreground aria-checked:shadow-sm'
            >
              <Icon className='size-3.5' />
            </RadioGroupItem>
          </TooltipTrigger>
          <TooltipContent className='flex items-center gap-2'>
            {label}
            <Shortcut hotkey={hotkey} />
          </TooltipContent>
        </Tooltip>
      ))}
    </RadioGroup>
  );
}
