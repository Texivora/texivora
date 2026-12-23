import type { ImportedTheme } from '@texivora/theme-import';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import type { ThemeImportForm } from './import-form';
import { ImportValue } from './import-value';

/** The choice that leaves a token as it is. */
const keep = 'keep';

/** Which of the values that were read a token becomes. */
export function ThemeImportChoice({
  form,
  token,
  values,
  hasDark,
}: {
  form: ThemeImportForm;
  token: { id: string; name: string };
  values: ImportedTheme[
    | 'colors'
    | 'fonts'
    | 'textStyles'
    | 'radii'
    | 'spacing'];
  hasDark: boolean;
}) {
  const match = form.context.useMultiStepFormData(
    ({ stepSchema }) =>
      stepSchema.value.step2.fields.matches.defaultValue[token.id],
  );

  function choose(value: string) {
    const { step2 } = form.stepSchema.value;
    const { [token.id]: _, ...others } = step2.fields.matches.defaultValue;

    step2.update({
      fields: ['fields.matches.defaultValue'],
      // Which tokens have a match differs from one import to the next.
      strict: false,
      updater: value === keep ? others : { ...others, [token.id]: value },
    });
  }

  return (
    <Select value={match ?? keep} onValueChange={choose}>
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
}
