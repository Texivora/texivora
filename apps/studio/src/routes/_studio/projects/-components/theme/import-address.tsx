import { Input } from '@texivora/ui/components/input';
import type { ComponentProps } from 'react';
import { importFields } from './import-form';

/** The address of the website to read. */
export const ThemeImportAddress = importFields.createComponent.forField({
  step: 'step1',
  field: 'address',
  render: function ThemeImportAddress(
    { defaultValue, onInputChange },
    props: Pick<
      ComponentProps<typeof Input>,
      'id' | 'aria-describedby' | 'aria-invalid'
    >,
  ) {
    return (
      <Input
        {...props}
        inputMode='url'
        autoComplete='url'
        required
        maxLength={2048}
        placeholder='acme.com'
        value={defaultValue}
        onChange={(event) => onInputChange(event.target.value)}
      />
    );
  },
});
