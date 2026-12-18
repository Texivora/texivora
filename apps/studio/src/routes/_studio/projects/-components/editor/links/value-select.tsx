import type { ValueLink } from '@texivora/kernel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';

/** Chooses a stable variable/column pair, keeping missing links visible. */
export function ValueSelect({
  label,
  value,
  image = false,
  onChange,
}: {
  label: string;
  value?: ValueLink | undefined;
  image?: boolean;
  onChange: (value: ValueLink | undefined) => void;
}) {
  const variables = useLinkableVariables();
  const choices = variables.flatMap(({ variable, columns }) =>
    columns
      .filter((column) => !image || column.type === 'image')
      .map((column) => ({
        key: JSON.stringify([variable.id, column.key]),
        label: `${variable.name}.${column.name}`,
        value: { variable: variable.id, column: column.key },
      })),
  );
  const selected = value
    ? JSON.stringify([value.variable, value.column])
    : 'none';

  return (
    <Select
      value={selected}
      onValueChange={(key) =>
        onChange(choices.find((item) => item.key === key)?.value)
      }
    >
      <SelectTrigger aria-label={label} className='w-full min-w-0 text-xs'>
        <SelectValue placeholder='Choose value' />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value='none'>Unlinked</SelectItem>
        {value && !choices.some((item) => item.key === selected) && (
          <SelectItem value={selected}>Missing variable or column</SelectItem>
        )}
        {choices.map((item) => (
          <SelectItem key={item.key} value={item.key}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
