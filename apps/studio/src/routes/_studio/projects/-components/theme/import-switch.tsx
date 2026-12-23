import { Label } from '@texivora/ui/components/label';
import { Switch } from '@texivora/ui/components/switch';
import { useId } from 'react';
import { importFields } from './import-form';

/** One of the choices below the tokens. */
export const ThemeImportSwitch = importFields.createComponent.forField({
  step: 'step2',
  fields: ['addRest', 'useScheme'],
  render: function ThemeImportSwitch(
    { defaultValue, onInputChange },
    { label }: { label: string },
  ) {
    const id = useId();

    return (
      <div className='flex items-center justify-between gap-4'>
        <Label htmlFor={id}>{label}</Label>
        <Switch
          id={id}
          checked={defaultValue}
          onCheckedChange={onInputChange}
        />
      </div>
    );
  },
});
