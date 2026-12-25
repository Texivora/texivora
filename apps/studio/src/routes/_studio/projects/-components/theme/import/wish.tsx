import {
  FieldDescription,
  FieldLabel,
  Field as FieldLayout,
} from '@texivora/ui/components/field';
import { Textarea } from '@texivora/ui/components/textarea';
import { useId } from 'react';
import { themeImport } from './form';

const { step1 } = themeImport.stepSchema.value;

/** What someone asks their agent for. It becomes a part of the prompt. */
export const ThemeWish = step1.createComponent.forField({
  field: 'wish',
  render: function ThemeWish({
    defaultValue,
    label,
    placeholder,
    onInputChange,
  }) {
    const id = useId();
    const helpId = useId();

    return (
      <FieldLayout className='gap-2'>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <Textarea
          id={id}
          aria-describedby={helpId}
          maxLength={2000}
          placeholder={placeholder}
          value={defaultValue}
          onChange={(event) => onInputChange(event.target.value)}
        />
        <FieldDescription id={helpId} className='text-xs'>
          Describe a look, name a website you like, point to your code, or mix
          them. Leave it empty, and your agent asks you.
        </FieldDescription>
      </FieldLayout>
    );
  },
});
