import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { cn } from '@texivora/ui/lib/utils';
import { CalendarIcon } from 'lucide-react';
import { type ComponentProps, useState } from 'react';
import { dateLabel } from '../../-utils/dates';
import { DateCalendar } from './date-calendar';

/** A date chosen from a calendar that opens below its button. */
export function DateInput({
  name,
  value,
  required = false,
  placeholder = 'Pick a date',
  onChange,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, 'name' | 'value' | 'onChange'> & {
  /** What the date is, which names its calendar. */
  name: string;
  value: string | undefined;
  required?: boolean;
  placeholder?: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='outline'
          className={cn(
            'w-full cursor-pointer justify-between font-normal',
            !value && 'text-muted-foreground',
            className,
          )}
          {...props}
        >
          {value ? dateLabel(value) : placeholder}
          <CalendarIcon className='text-muted-foreground' />
        </Button>
      </PopoverTrigger>
      <PopoverContent align='start' className='w-auto gap-0 p-0'>
        <PopoverTitle className='sr-only'>{name}</PopoverTitle>
        <DateCalendar
          value={value}
          required={required}
          onPick={(next) => {
            setOpen(false);
            onChange(next);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
