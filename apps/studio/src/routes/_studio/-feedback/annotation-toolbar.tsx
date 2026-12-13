import { formatForDisplay } from '@tanstack/react-hotkeys';
import { Button } from '@texivora/ui/components/button';
import { Kbd } from '@texivora/ui/components/kbd';
import { Separator } from '@texivora/ui/components/separator';
import { Tooltip } from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  MessageSquarePlus,
  Monitor,
  MousePointer2,
  X,
} from 'lucide-react';
import { type ComponentProps, useState } from 'react';
import { AnnotationHelp } from './annotation-help';
import { FeedbackHintContent, FeedbackHintTrigger } from './hint';

/** Top bar for choosing what to annotate, like the Windows screenshot toolbar. */
export function AnnotationToolbar({
  role = 'toolbar',
  'aria-label': label = 'Annotation tools',
  className,
  selectedCount,
  noteOpen,
  pageSelected,
  onSelectElement,
  onSelectPage,
  onAddNote,
  onClose,
  ...props
}: ComponentProps<'div'> & {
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
      role={role}
      aria-label={label}
      className={cn(
        'pointer-events-auto fixed left-1/2 z-90 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-2xl',
        // Clear of the feedback button on phones.
        atTop ? 'top-4' : 'bottom-20',
        className,
      )}
      {...props}
    >
      <Tooltip>
        <FeedbackHintTrigger>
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
        </FeedbackHintTrigger>
        <FeedbackHintContent side={hintSide}>
          Click an element to add a note
        </FeedbackHintContent>
      </Tooltip>
      <Tooltip>
        <FeedbackHintTrigger>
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
        </FeedbackHintTrigger>
        <FeedbackHintContent side={hintSide}>
          Add a note about the whole page
        </FeedbackHintContent>
      </Tooltip>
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
      <Tooltip>
        <FeedbackHintTrigger>
          <Button
            type='button'
            size='icon-sm'
            variant='ghost'
            aria-label={moveLabel}
            onClick={() => setAtTop(!atTop)}
          >
            {atTop ? <ArrowDownToLine /> : <ArrowUpToLine />}
          </Button>
        </FeedbackHintTrigger>
        <FeedbackHintContent side={hintSide}>{moveLabel}</FeedbackHintContent>
      </Tooltip>
      <Tooltip>
        <FeedbackHintTrigger>
          <Button
            type='button'
            size='icon-sm'
            variant='ghost'
            aria-label='Close annotation tools'
            onClick={onClose}
          >
            <X />
          </Button>
        </FeedbackHintTrigger>
        <FeedbackHintContent side={hintSide}>
          Stop annotating<Kbd>{formatForDisplay('Mod+Shift+A')}</Kbd>
          <Kbd>{formatForDisplay('Escape')}</Kbd>
        </FeedbackHintContent>
      </Tooltip>
    </div>
  );
}
