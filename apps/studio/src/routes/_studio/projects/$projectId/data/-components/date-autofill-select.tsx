import { type DateAutofill, dateAutofill } from '@texivora/kernel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';

/** When a date field fills itself in, unless someone picks a date first. */
export function DateAutofillSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: DateAutofill | undefined;
  onChange: (value: DateAutofill | undefined) => void;
}) {
  return (
    <Select
      value={value ?? 'never'}
      onValueChange={(next) => onChange(dateAutofill.safeParse(next).data)}
    >
      <SelectTrigger aria-label={label} className='col-span-4 w-full'>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value='never'>Filled in by hand</SelectItem>
        <SelectItem value='created'>
          Fills in when an item is created
        </SelectItem>
        <SelectItem value='published'>
          Fills in when an item is first published
        </SelectItem>
      </SelectContent>
    </Select>
  );
}
