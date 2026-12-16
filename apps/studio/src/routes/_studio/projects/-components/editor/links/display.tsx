import type { ValueDisplay } from '@texivora/kernel';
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

/** Explicit display choices belong to each value, rather than its variable. */
export function ValueDisplayInput({
  value = {},
  onChange,
}: {
  value?: ValueDisplay | undefined;
  onChange: (value: ValueDisplay) => void;
}) {
  return (
    <div className='grid min-w-0 gap-2 text-xs'>
      <Label className='grid gap-1'>
        Date format
        <Select
          value={value.date ?? 'stored'}
          onValueChange={(next) =>
            onChange({
              ...value,
              date:
                next === 'stored' ? undefined : (next as ValueDisplay['date']),
            })
          }
        >
          <SelectTrigger aria-label='Date format'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='stored'>As stored</SelectItem>
            <SelectItem value='medium'>Mar 4, 2026</SelectItem>
            <SelectItem value='long'>March 4, 2026</SelectItem>
            <SelectItem value='short'>3/4/26</SelectItem>
            <SelectItem value='iso'>2026-03-04</SelectItem>
          </SelectContent>
        </Select>
      </Label>
      <Label className='grid gap-1'>
        Decimal places
        <Input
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
      <Label className='grid gap-1'>
        Letter case
        <Select
          value={value.case ?? 'stored'}
          onValueChange={(next) =>
            onChange({
              ...value,
              case:
                next === 'stored' ? undefined : (next as ValueDisplay['case']),
            })
          }
        >
          <SelectTrigger aria-label='Letter case'>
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
      <Label className='grid gap-1'>
        Maximum characters
        <Input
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
      </Label>
      <Label className='grid gap-1'>
        When empty
        <Input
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
