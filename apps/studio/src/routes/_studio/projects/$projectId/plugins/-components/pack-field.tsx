import type { AnyFieldApi } from '@tanstack/react-form';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';

/** What a form asks about who made a pack, by the name of its field. */
export const creditFields = [
  { name: 'author', label: 'Made by', placeholder: '', hint: undefined },
  {
    name: 'license',
    label: 'License',
    placeholder: 'Our own icons',
    hint: 'How you may use them, such as the license you bought.',
  },
  {
    name: 'website',
    label: 'Website',
    placeholder: 'https://',
    hint: 'Where their license is, or your own site if you drew them.',
  },
] as const;

/** One line of text about a pack. */
export function PackField({
  field,
  label,
  placeholder,
  hint,
}: {
  field: AnyFieldApi;
  label: string;
  placeholder?: string;
  hint?: string | undefined;
}) {
  const id = `pack-${field.name}`;
  const { isValid, errors } = field.state.meta;

  return (
    <Field className='gap-1.5' data-invalid={!isValid}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        placeholder={placeholder}
        autoComplete='off'
        aria-invalid={!isValid}
        value={field.state.value}
        onChange={(event) => field.handleChange(event.target.value)}
      />
      {hint && <FieldDescription>{hint}</FieldDescription>}
      <FieldError errors={errors} />
    </Field>
  );
}
