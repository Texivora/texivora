import { drawnLinkWords, type WordLink } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { Unlink } from 'lucide-react';
import { ActionInput } from '../links/action-input';
import { useCanvasPage } from './data';

/** Linked words of a selected text. Clicking them opens where they lead. */
export function LinkToken({
  link,
  onChange,
}: {
  link: WordLink;
  /** Takes the link, or only its words. */
  onChange: (part: WordLink | string) => void;
}) {
  const page = useCanvasPage();

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          aria-label={`Link ${link.words}`}
          className='pointer-events-auto inline h-auto rounded-none p-0 align-baseline font-[inherit] text-[length:inherit] leading-[inherit] whitespace-pre-line text-inherit underline hover:bg-primary/10'
          onPointerDown={(event) => event.stopPropagation()}
        >
          {drawnLinkWords(link.words)}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='start'
        // Leaves the words clear while it slides in, for double-clicks.
        sideOffset={12}
        className='w-64 gap-2 p-3 text-xs'
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <PopoverHeader className='flex-row items-center justify-between'>
          <PopoverTitle className='text-xs'>Link</PopoverTitle>
          <Button
            type='button'
            variant='ghost'
            size='icon-xs'
            aria-label='Remove link'
            title='Remove link, keeping its words'
            onClick={() => onChange(link.words)}
          >
            <Unlink />
          </Button>
        </PopoverHeader>
        <ActionInput
          required
          action={link.action}
          document={page}
          onChange={(action) => action && onChange({ ...link, action })}
        />
      </PopoverContent>
    </Popover>
  );
}
