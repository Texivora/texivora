import type { ValueDisplay } from '@texivora/kernel';
import type { ColumnType } from '@texivora/queries';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Switch } from '@texivora/ui/components/switch';

const dateTypes = new Set<ColumnType>(['date', 'datetime']);
const wordTypes = new Set<ColumnType>([
  'text',
  'long-text',
  'formatted',
  'choice',
  'link',
  'id',
  'reference',
  'unknown',
]);

/**
 * How one value is shown, with only the choices its column's type can use:
 * dates get formats, numbers get decimals and thousands, and words get
 * letter case and a length. Every type can say what shows when it is empty.
 */
export function ValueDisplayInput({
  value = {},
  type,
  onChange,
}: {
  value?: ValueDisplay | undefined;
  /** The column's type; left out while the column is missing. */
  type: ColumnType | undefined;
  onChange: (value: ValueDisplay) => void;
}) {
  return (
    <div className='grid min-w-0 gap-2 text-xs'>
      {type && dateTypes.has(type) && (
        <Label className='grid gap-1 text-xs font-normal'>
          Date format
          <Select
            value={
              // Moments read as a date unless told otherwise.
              value.date ?? (type === 'datetime' ? 'medium' : 'stored')
            }
            onValueChange={(next) =>
              onChange({
                ...value,
                date:
                  next === 'stored'
                    ? undefined
                    : (next as ValueDisplay['date']),
              })
            }
          >
            <SelectTrigger
              size='sm'
              aria-label='Date format'
              className='h-7 w-full text-xs'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {type === 'date' && (
                <SelectItem value='stored'>As stored</SelectItem>
              )}
              <SelectItem value='medium'>Mar 4, 2026</SelectItem>
              <SelectItem value='long'>March 4, 2026</SelectItem>
              <SelectItem value='short'>3/4/26</SelectItem>
              <SelectItem value='iso'>2026-03-04</SelectItem>
            </SelectContent>
          </Select>
        </Label>
      )}
      {type === 'number' && (
        <>
          <Label className='grid gap-1 text-xs font-normal'>
            Decimal places
            <Input
              className='h-7 text-xs'
              aria-label='Decimal places'
              type='number'
              min={0}
              max={6}
              value={value.decimals ?? ''}
              onChange={(event) => {
                const next = event.target.valueAsNumber;

                if (
                  event.target.value === '' ||
                  (Number.isInteger(next) && next >= 0 && next <= 6)
                ) {
                  onChange({
                    ...value,
                    decimals: Number.isNaN(next) ? undefined : next,
                  });
                }
              }}
            />
          </Label>
          <Label className='flex items-center justify-between'>
            Separate thousands
            <Switch
              aria-label='Separate thousands'
              checked={value.grouping ?? false}
              onCheckedChange={(grouping) => onChange({ ...value, grouping })}
            />
          </Label>
        </>
      )}
      {type && wordTypes.has(type) && (
        <>
          {type !== 'formatted' && (
            <Label className='grid gap-1 text-xs font-normal'>
              Letter case
              <Select
                value={value.case ?? 'stored'}
                onValueChange={(next) =>
                  onChange({
                    ...value,
                    case:
                      next === 'stored'
                        ? undefined
                        : (next as ValueDisplay['case']),
                  })
                }
              >
                <SelectTrigger
                  size='sm'
                  aria-label='Letter case'
                  className='h-7 w-full text-xs'
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='stored'>As stored</SelectItem>
                  <SelectItem value='upper'>UPPERCASE</SelectItem>
                  <SelectItem value='lower'>lowercase</SelectItem>
                  <SelectItem value='title'>Title Case</SelectItem>
                  <SelectItem value='sentence'>Sentence case</SelectItem>
                </SelectContent>
              </Select>
            </Label>
          )}
          <Label className='grid gap-1 text-xs font-normal'>
            Maximum characters
            <Input
              className='h-7 text-xs'
              aria-label='Maximum characters'
              type='number'
              min={1}
              max={2000}
              value={value.truncate ?? ''}
              onChange={(event) => {
                const next = event.target.valueAsNumber;

                if (
                  event.target.value === '' ||
                  (Number.isInteger(next) && next > 0 && next <= 2000)
                ) {
                  onChange({
                    ...value,
                    truncate: Number.isNaN(next) ? undefined : next,
                  });
                }
              }}
            />
            {type === 'formatted' && (
              <span className='text-muted-foreground'>
                Shows the first words without formatting
              </span>
            )}
          </Label>
        </>
      )}
      <Label className='grid gap-1 text-xs font-normal'>
        When empty
        <Input
          className='h-7 text-xs'
          aria-label='When empty'
          maxLength={200}
          value={value.empty ?? ''}
          onChange={(event) =>
            onChange({ ...value, empty: event.target.value })
          }
        />
      </Label>
    </div>
  );
}
