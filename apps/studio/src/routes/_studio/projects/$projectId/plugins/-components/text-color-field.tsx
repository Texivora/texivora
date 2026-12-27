import { Checkbox } from '@texivora/ui/components/checkbox';
import { Field, FieldLabel } from '@texivora/ui/components/field';

/** Whether black icons turn into the color of the text they are beside. */
export function TextColorField({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Field orientation='horizontal'>
      <Checkbox
        id='pack-text-color'
        className='cursor-pointer'
        checked={checked}
        onCheckedChange={(next) => onChange(next === true)}
      />
      <FieldLabel htmlFor='pack-text-color' className='cursor-pointer'>
        Icons with one color use the color of the text around them
      </FieldLabel>
    </Field>
  );
}
