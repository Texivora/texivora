import { toolFileTypes } from '@texivora/core-plugin';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { useId } from 'react';

const groups = [
  { label: 'PDFs', type: 'application/pdf' },
  { label: 'Images', type: 'image/*' },
  { label: 'Text files', type: 'text/*' },
];

export function AllowedFiles({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const types = toolFileTypes(value.toLowerCase());

  return (
    <Field className='gap-2'>
      <FieldLabel htmlFor={id}>Allowed files</FieldLabel>
      <div className='flex flex-wrap gap-2'>
        {groups.map(({ label, type }) => {
          const selected = types.includes(type);

          return (
            <Button
              key={type}
              type='button'
              size='sm'
              variant={selected ? 'secondary' : 'outline'}
              aria-pressed={selected}
              onClick={() =>
                onChange(
                  (selected
                    ? types.filter((item) => item !== type)
                    : [...types, type]
                  ).join(', '),
                )
              }
            >
              {label}
            </Button>
          );
        })}
      </div>
      <Input
        id={id}
        aria-describedby={`${id}-help`}
        placeholder='Any file type'
        maxLength={200}
        value={value}
        onChange={({ target }) => onChange(target.value)}
      />
      <FieldDescription id={`${id}-help`}>
        Pick file groups or enter extensions such as .tex, separated by commas.
        Leave this blank to allow any file.
      </FieldDescription>
    </Field>
  );
}
