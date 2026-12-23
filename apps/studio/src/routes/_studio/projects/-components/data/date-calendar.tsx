import { Button } from '@texivora/ui/components/button';
import { Calendar } from '@texivora/ui/components/calendar';
import { parseDate, storedDate } from '../../-utils/dates';

/** Picks a stored calendar date, or clears it when it may be empty. */
export function DateCalendar({
  value,
  required = false,
  onPick,
}: {
  value: string | undefined;
  required?: boolean;
  onPick: (value: string | undefined) => void;
}) {
  const date = value ? parseDate(value) : undefined;

  return (
    <>
      <Calendar
        mode='single'
        captionLayout='dropdown'
        endMonth={new Date(new Date().getFullYear() + 20, 11)}
        selected={date}
        {...(date && { defaultMonth: date })}
        onSelect={(next) => {
          // Picking the chosen day again keeps it; Clear removes it.
          onPick(next ? storedDate(next) : value);
        }}
      />
      {date && !required && (
        <Button
          type='button'
          size='sm'
          variant='ghost'
          className='mx-3 mb-3 cursor-pointer'
          onClick={() => onPick(undefined)}
        >
          Clear
        </Button>
      )}
    </>
  );
}
