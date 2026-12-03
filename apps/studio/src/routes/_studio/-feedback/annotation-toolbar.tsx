import { formatForDisplay } from '@tanstack/react-hotkeys';
import { Button } from '@texivora/ui/components/button';
import { Separator } from '@texivora/ui/components/separator';
import { cn } from '@texivora/ui/lib/utils';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  MessageSquarePlus,
  Monitor,
  MousePointer2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { AnnotationHelp } from './annotation-help';
import { FeedbackHint } from './hint';

/** Top bar for choosing what to annotate, like the Windows screenshot toolbar. */
export function AnnotationToolbar({
  selectedCount,
  noteOpen,
  pageSelected,
  onSelectElement,
  onSelectPage,
  onAddNote,
  onClose,
}: {
  selectedCount: number;
  noteOpen: boolean;
  pageSelected: boolean;
  onSelectElement: () => void;
  onSelectPage: () => void;
  onAddNote: () => void;
  onClose: () => void;
}) {
  const [atTop, setAtTop] = useState(true);
  const moveLabel = atTop ? 'Move to the bottom' : 'Move to the top';
  const hintSide = atTop ? 'bottom' : 'top';

  return (
    <div
      data-feedback-ui
      data-above-dialogs='active'
      role='toolbar'
      aria-label='Annotation tools'
      className={cn(
        'pointer-events-auto fixed left-1/2 z-90 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-2xl',
        // Clear of the feedback button on phones.
        atTop ? 'top-4' : 'bottom-20',
      )}
    >
      <FeedbackHint label='Click an element to add a note' side={hintSide}>
        <Button
          type='button'
          size='sm'
          variant={pageSelected ? 'ghost' : 'default'}
          aria-label='Element'
          aria-pressed={!pageSelected}
          onClick={onSelectElement}
        >
          <MousePointer2 />
          <span className='hidden sm:inline'>Element</span>
        </Button>
      </FeedbackHint>
      <FeedbackHint label='Add a note about the whole page' side={hintSide}>
        <Button
          type='button'
          size='sm'
          variant={pageSelected ? 'default' : 'ghost'}
          aria-label='Entire page'
          aria-pressed={pageSelected}
          onClick={onSelectPage}
        >
          <Monitor />
          <span className='hidden sm:inline'>Entire page</span>
        </Button>
      </FeedbackHint>
      {selectedCount > 0 && !noteOpen ? (
        <>
          <Separator orientation='vertical' className='h-6!' />
          <Button type='button' size='sm' onClick={onAddNote}>
            <MessageSquarePlus />
            Add note ({selectedCount})
          </Button>
        </>
      ) : null}
      <Separator orientation='vertical' className='h-6!' />
      <AnnotationHelp
        side={hintSide}
        dismissed={selectedCount > 0 || noteOpen}
      />
      <FeedbackHint label={moveLabel} side={hintSide}>
        <Button
          type='button'
          size='icon-sm'
          variant='ghost'
          aria-label={moveLabel}
          onClick={() => setAtTop(!atTop)}
        >
          {atTop ? <ArrowDownToLine /> : <ArrowUpToLine />}
        </Button>
      </FeedbackHint>
      <FeedbackHint
        label='Stop annotating'
        keys={[formatForDisplay('Mod+Shift+A'), formatForDisplay('Escape')]}
        side={hintSide}
      >
        <Button
          type='button'
          size='icon-sm'
          variant='ghost'
          aria-label='Close annotation tools'
          onClick={onClose}
        >
          <X />
        </Button>
      </FeedbackHint>
    </div>
  );
}
