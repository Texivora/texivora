import { Button } from '@texivora/ui/components/button';
import { PlusIcon } from 'lucide-react';
import { useState } from 'react';
import {
  ColorArea,
  ColorField,
  ColorSlider,
  ColorSwatch,
  EyeDropperButton,
} from './color-primitives';
import {
  type ColorFormat,
  type Hsva,
  hexToHsva,
  hsvaToHex,
  isSameColor,
} from './lib/color-utils';

const initialSaved = [
  '#fb923c',
  '#fcd34d',
  '#2dd4bf',
  '#3b82f6',
  '#38bdf8',
].map((hex) => hexToHsva(hex) as Hsva);

/**
 * Color Picker 01 from shadcn space, controlled: it reads and writes hex
 * colors, with two more digits for opacity below 100%.
 */
export function ColorPicker01({
  value,
  onChange,
}: {
  value: string;
  onChange: (hex: string) => void;
}) {
  const [color, setColor] = useState<Hsva>(
    () => hexToHsva(value) ?? (hexToHsva('#3b82f6') as Hsva),
  );
  const [format, setFormat] = useState<ColorFormat>('hex');
  const [saved, setSaved] = useState<Hsva[]>(initialSaved);

  const alreadySaved = saved.some((item) => isSameColor(item, color));

  function change(next: Hsva) {
    setColor(next);
    onChange(hsvaToHex(next, true));
  }

  function addColor() {
    if (!alreadySaved) {
      setSaved((current) => [...current, color].slice(-14));
    }
  }

  return (
    <div className='flex w-full max-w-xs flex-col gap-4'>
      <ColorArea color={color} onChange={change} />

      <div className='flex items-center gap-3'>
        <EyeDropperButton onPick={change} />
        <div className='flex flex-1 flex-col gap-3'>
          <ColorSlider channel='hue' color={color} onChange={change} />
          <ColorSlider channel='alpha' color={color} onChange={change} />
        </div>
      </div>

      <ColorField
        color={color}
        onChange={change}
        format={format}
        onFormatChange={setFormat}
      />

      <div className='flex flex-col gap-2 border-t border-border pt-4'>
        <p className='text-xs font-medium text-muted-foreground'>Saved</p>
        <div className='flex flex-wrap gap-2'>
          {saved.map((item, index) => (
            <ColorSwatch
              key={index}
              color={item}
              size='sm'
              selected={isSameColor(item, color)}
              onSelect={() => change(item)}
            />
          ))}
          <Button
            type='button'
            variant='outline'
            size='icon-sm'
            onClick={addColor}
            disabled={alreadySaved}
            aria-label='Save current color'
            className='size-6 cursor-pointer rounded-md'
          >
            <PlusIcon />
          </Button>
        </div>
      </div>
    </div>
  );
}
