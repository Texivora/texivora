import type { ElementField } from '@texivora/editor-plugin/elements';
import type { PluginNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@texivora/ui/components/select';
import { Switch } from '@texivora/ui/components/switch';
import { useState } from 'react';
import { AssetPicker } from '../../assets/picker';
import { AssetThumbnail } from '../../assets/thumbnail';
import { InspectorSelectTrigger } from '../inspector-select-trigger';

type Value = NonNullable<PluginNode['props']>[string];

/** What a choice shows when nothing was chosen. */
const usual = 'usual';

function valueOf(field: ElementField, text: string): Value | undefined {
  if (field.type !== 'number') {
    return text === '' && field.isOptional ? undefined : text;
  }

  const number = Number(text);

  return text.trim() === '' || Number.isNaN(number) ? undefined : number;
}

/** An image of the library, chosen there. */
function ImageControl({
  field,
  value,
  isDisabled,
  onChange,
}: {
  field: ElementField;
  value: Value | undefined;
  isDisabled: boolean;
  onChange: (value: Value | undefined) => void;
}) {
  const [isPicking, setIsPicking] = useState(false);
  const chosen = typeof value === 'object' ? value : undefined;

  return (
    <div className='flex items-center justify-end gap-1.5'>
      {chosen && (
        <AssetThumbnail
          assetId={chosen.assetId}
          label={field.label}
          onRemove={
            field.isOptional && !isDisabled
              ? () => onChange(undefined)
              : undefined
          }
        />
      )}
      <AssetPicker
        open={isPicking}
        onOpenChange={setIsPicking}
        onPick={({ assetId }) => {
          setIsPicking(false);
          onChange({ type: 'asset', assetId });
        }}
      >
        <Button
          type='button'
          size='sm'
          variant='outline'
          aria-label={`${chosen ? 'Replace' : 'Choose'} ${field.label}`}
          disabled={isDisabled}
        >
          {chosen ? 'Replace' : 'Choose'}
        </Button>
      </AssetPicker>
    </div>
  );
}

/** One value of an element. The plugin says which there are. */
export function FieldControl({
  field,
  value,
  isDisabled,
  onChange,
}: {
  field: ElementField;
  value: Value | undefined;
  isDisabled: boolean;
  onChange: (value: Value | undefined) => void;
}) {
  switch (field.type) {
    case 'image':
      return (
        <ImageControl
          field={field}
          value={value}
          isDisabled={isDisabled}
          onChange={onChange}
        />
      );
    case 'switch':
      return (
        <Switch
          aria-label={field.label}
          checked={value === true}
          disabled={isDisabled}
          onCheckedChange={onChange}
        />
      );
    case 'choice':
      return (
        <Select
          value={value === undefined ? usual : String(value)}
          disabled={isDisabled}
          onValueChange={(chosen) =>
            onChange(chosen === usual ? undefined : chosen)
          }
        >
          <InspectorSelectTrigger aria-label={field.label}>
            <SelectValue />
          </InspectorSelectTrigger>
          <SelectContent>
            {field.isOptional && <SelectItem value={usual}>Usual</SelectItem>}
            {field.options.map((option) => (
              <SelectItem key={option} value={option}>
                {option.charAt(0).toUpperCase() + option.slice(1)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    default:
      return (
        <Input
          // Shows the document's value once it changes elsewhere.
          key={String(value)}
          aria-label={field.label}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          defaultValue={value === undefined ? '' : String(value)}
          maxLength={2000}
          disabled={isDisabled}
          className='h-8 text-xs'
          onBlur={(event) => {
            const next = valueOf(field, event.target.value);

            if (next !== value) {
              onChange(next);
            }
          }}
        />
      );
  }
}
