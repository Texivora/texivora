import type { ImportedKind, ImportedTheme } from '@texivora/theme-import';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { themeImport } from './form';
import { ImportValue } from './value';

/** The choice that leaves a token as it is. */
const keep = 'keep';
const { step2 } = themeImport.stepSchema.value;

/** Which of the values that were read a token becomes. */
export const TokenMatch = step2.createComponent.forField({
  field: 'matches',
  render: function TokenMatch(
    { defaultValue: matches, onInputChange },
    {
      token,
      values,
      hasDark,
    }: {
      token: { id: string; name: string };
      values: ImportedTheme[ImportedKind];
      hasDark: boolean;
    },
  ) {
    function choose(value: string) {
      const { [token.id]: _, ...others } = matches;

      onInputChange(
        value === keep ? others : { ...others, [token.id]: value },
        // Which tokens have a match changes with each choice.
        { strict: false },
      );
    }

    return (
      <Select value={matches[token.id] ?? keep} onValueChange={choose}>
        <SelectTrigger
          aria-label={`${token.name} becomes`}
          size='sm'
          className='min-w-0 flex-1 cursor-pointer text-xs'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={keep} className='cursor-pointer'>
            Keep as it is
          </SelectItem>
          {values.map((value) => (
            <SelectItem
              key={value.key}
              value={value.key}
              className='cursor-pointer'
            >
              <ImportValue value={value} dark={hasDark} />
              {'original' in value ? value.original : value.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  },
});
