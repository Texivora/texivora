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
  SquareStack,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { FeedbackHint } from './hint';
import type { AnnotationMode } from './lib/types';

/** Top bar for choosing what to annotate, like the Windows screenshot toolbar. */
export function AnnotationToolbar({
  mode,
  selectedCount,
  onModeChange,
  onSelectPage,
  onAddNote,
  onClose,
}: {
  mode: AnnotationMode;
  selectedCount: number;
  onModeChange: (mode: AnnotationMode) => void;
  onSelectPage: () => void;
  onAddNote: () => void;
  onClose: () => void;
}) {
  const [atTop, setAtTop] = useState(true);
  const moveLabel = atTop ? 'Move to the bottom' : 'Move to the top';

  return (
    <div
      data-feedback-ui
      role='toolbar'
      aria-label='Annotation tools'
      className={cn(
        'fixed left-1/2 z-90 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-2xl',
        // Clear of the feedback button on phones.
        atTop ? 'top-4' : 'bottom-20',
      )}
    >
      <FeedbackHint
        label='Click one thing to add a note'
        side={atTop ? 'bottom' : 'top'}
      >
        <Button
          type='button'
          size='sm'
          variant={mode === 'element' ? 'default' : 'ghost'}
          aria-label='Element'
          aria-pressed={mode === 'element'}
          onClick={() => onModeChange('element')}
        >
          <MousePointer2 />
          <span className='hidden sm:inline'>Element</span>
        </Button>
      </FeedbackHint>
      <FeedbackHint
        label='Click several things, then add one note for all of them'
        side={atTop ? 'bottom' : 'top'}
      >
        <Button
          type='button'
          size='sm'
          variant={mode === 'several' ? 'default' : 'ghost'}
          aria-label='Several elements'
          aria-pressed={mode === 'several'}
          onClick={() => onModeChange('several')}
        >
          <SquareStack />
          <span className='hidden sm:inline'>Several elements</span>
        </Button>
      </FeedbackHint>
      <FeedbackHint
        label='Add a note about the whole page'
        side={atTop ? 'bottom' : 'top'}
      >
        <Button
          type='button'
          size='sm'
          variant='ghost'
          aria-label='Entire page'
          onClick={onSelectPage}
        >
          <Monitor />
          <span className='hidden sm:inline'>Entire page</span>
        </Button>
      </FeedbackHint>
      {mode === 'several' ? (
        <>
          <Separator orientation='vertical' className='h-6!' />
          <Button
            type='button'
            size='sm'
            disabled={selectedCount === 0}
            onClick={onAddNote}
          >
            <MessageSquarePlus />
            Add note ({selectedCount})
          </Button>
        </>
      ) : null}
      <Separator orientation='vertical' className='h-6!' />
      <FeedbackHint label={moveLabel} side={atTop ? 'bottom' : 'top'}>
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
        side={atTop ? 'bottom' : 'top'}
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
