import { Button } from '@texivora/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import type { LucideIcon } from 'lucide-react';

export type ChoiceOption<TValue extends string> = {
  value: TValue;
  label: string;
  icon: LucideIcon;
};

/** A row of icon buttons that picks one value, with the chosen one raised. */
export function Choices<TValue extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ChoiceOption<TValue>[];
  value: TValue;
  onChange: (value: TValue) => void;
}) {
  return (
    <div
      role='group'
      aria-label={label}
      className='flex rounded-md bg-muted/60 p-0.5'
    >
      {options.map((option) => (
        <Tooltip key={option.value}>
          <TooltipTrigger asChild>
            <Button
              type='button'
              variant='ghost'
              size='icon-xs'
              aria-label={option.label}
              aria-pressed={value === option.value}
              className={cn(
                'cursor-pointer',
                value === option.value && 'bg-background shadow-xs',
              )}
              onClick={() => onChange(option.value)}
            >
              <option.icon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{option.label}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
