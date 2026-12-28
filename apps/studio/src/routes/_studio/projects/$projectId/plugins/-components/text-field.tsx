import type { AnyFieldApi } from '@tanstack/react-form';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';

/** One line of text about a plugin. */
export function PluginTextField({
  field,
  label,
  placeholder,
  hint,
  type,
}: {
  field: AnyFieldApi;
  label: string;
  placeholder?: string | undefined;
  hint?: string | undefined;
  /** What it is, for the keyboard of a phone. The schema checks it. */
  type?: 'text' | 'url';
}) {
  const id = `plugin-${field.name}`;
  const { isValid, errors } = field.state.meta;

  return (
    <Field className='gap-1.5' data-invalid={!isValid}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        placeholder={placeholder}
        inputMode={type}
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
