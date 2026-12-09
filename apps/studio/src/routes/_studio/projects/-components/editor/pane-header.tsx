import { Button } from '@texivora/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Maximize, X } from 'lucide-react';

export function PaneHeader({
  pane,
  pageId,
  pages,
  onChoose,
  onFit,
  onClose,
}: {
  pane: 'left' | 'right';
  pageId: string;
  pages: { id: string; name: string }[];
  onChoose: (id: string) => void;
  onFit: () => void;
  onClose: () => void;
}) {
  return (
    <div className='flex h-10 shrink-0 items-center gap-1 border-b px-2'>
      <Select value={pageId} onValueChange={onChoose}>
        <SelectTrigger
          aria-label={`${pane === 'left' ? 'Left' : 'Right'} pane page`}
          className='h-7 min-w-0 flex-1 border-0 text-xs shadow-none'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {pages.map((page) => (
            <SelectItem key={page.id} value={page.id}>
              {page.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type='button'
        size='icon-xs'
        variant='ghost'
        aria-label={`Fit ${pane} page`}
        className='cursor-pointer'
        onClick={onFit}
      >
        <Maximize />
      </Button>
      <Button
        type='button'
        size='icon-xs'
        variant='ghost'
        aria-label={`Close ${pane} pane`}
        className='cursor-pointer'
        onClick={onClose}
      >
        <X />
      </Button>
    </div>
  );
}
