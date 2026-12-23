import { Label } from '@texivora/ui/components/label';
import { Switch } from '@texivora/ui/components/switch';
import { useId } from 'react';
import { themeImport } from './form';

const { step2 } = themeImport.stepSchema.value;

/** One of the choices below the tokens. */
export const ChoiceSwitch = step2.createComponent.forField({
  fields: ['addRest', 'useScheme'],
  render: function ChoiceSwitch(
    { defaultValue, onInputChange },
    { text }: { text: string },
  ) {
    const id = useId();

    return (
      <div className='flex items-center justify-between gap-4'>
        <Label htmlFor={id}>{text}</Label>
        <Switch
          id={id}
          checked={defaultValue}
          onCheckedChange={(checked) => onInputChange(checked)}
        />
      </div>
    );
  },
});
