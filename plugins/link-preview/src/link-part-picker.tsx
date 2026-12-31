import type { ValueSourceProps } from '@texivora/editor-plugin';
import { Button } from '@texivora/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { useState } from 'react';
import { type LinkPart, linkSettings, partNames, partsFor } from './parts';

/** Chooses the link, and what of its page shows. */
export function LinkPartPicker({
  inputs,
  settings,
  shows,
  valueName,
  valuePicker,
  onChange,
}: ValueSourceProps) {
  const parts = partsFor(shows);
  const saved = linkSettings.safeParse(settings).data?.part;
  const [part, setPart] = useState<LinkPart>(
    saved && parts.includes(saved) ? saved : parts[0]!,
  );
  const { link } = inputs;

  return (
    <div className='flex max-w-3xl items-center gap-2 text-xs'>
      <span className='shrink-0 text-muted-foreground'>Show the</span>
      <Select
        value={part}
        onValueChange={(next) => {
          setPart(next as LinkPart);

          if (link) {
            onChange({ inputs: { link }, settings: { part: next } });
          }
        }}
      >
        <SelectTrigger
          size='sm'
          aria-label='Part of the preview'
          className='w-32 text-xs'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {parts.map((name) => (
            <SelectItem key={name} value={name}>
              {partNames[name]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className='shrink-0 text-muted-foreground'>of</span>
      {valuePicker({
        value: link,
        onPick: (from) =>
          onChange({ inputs: { link: from }, settings: { part } }),
        children: (
          <Button
            type='button'
            size='sm'
            variant='outline'
            aria-label={link ? `Link: ${valueName(link)}` : 'Link'}
            className='min-w-0 flex-1 justify-start text-xs font-normal'
          >
            <span className='truncate'>
              {link ? valueName(link) : 'Choose a link'}
            </span>
          </Button>
        ),
      })}
    </div>
  );
}
