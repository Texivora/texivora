import { formatForDisplay, useHotkey } from '@tanstack/react-hotkeys';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { Kbd } from '@texivora/ui/components/kbd';
import { Label } from '@texivora/ui/components/label';
import { Textarea } from '@texivora/ui/components/textarea';
import { Tooltip } from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import {
  ChevronDown,
  Eraser,
  MoreHorizontal,
  MousePointer2,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useFeedback } from './context';
import { FeedbackHintContent, FeedbackHintTrigger } from './hint';
import {
  ImageAttachments,
  ImageAttachmentsButton,
  ImageAttachmentsDropzone,
  ImageAttachmentsList,
} from './image-attachments';
import { getNotesDraftKey } from './lib/drafts';
import { countFeedbackItems } from './lib/stats';
import { readPageScreenshot } from './lib/storage';
import { FeedbackStatusMessage } from './status-message';

const CLEAR_PAGE_KEYS = 'Mod+Shift+Backspace';
const CLEAR_ALL_KEYS = 'Mod+Alt+Shift+Backspace';

/**
 * Panel body for the current page: notes with an attached Save, Annotate, Send, and a footer with
 * a menu for the destructive clears (each confirmed in a dialog).
 * It only mounts while the panel is open, so its hotkeys are panel-scoped.
 */
export function FeedbackPanel() {
  const {
    pathname,
    pages,
    drafts,
    annotating,
    setAnnotating,
    setPanelOpen,
    setReviewOpen,
    saveAllDrafts,
    setStatus,
    updateDraft,
    updateDraftImages,
    savePageDrafts,
    clearPage,
    clearAll,
    captureScreenshot,
  } = useFeedback();
  const [clearing, setClearing] = useState<'page' | 'all' | null>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const page = pages[pathname];
  const savedNotes = page?.notes ?? '';
  const annotationCount = page?.annotations.length ?? 0;
  const total = countFeedbackItems(pages);
  const notesDraft = drafts[getNotesDraftKey(pathname)];
  const notes = notesDraft?.text ?? savedNotes;
  const images = notesDraft?.images ?? page?.images ?? [];
  const pageDrafts = Object.values(drafts).filter(
    (draft) => draft.path === pathname,
  );
  const dirty = pageDrafts.length > 0;
  const annotationDrafted = pageDrafts.some(
    (draft) =>
      draft.kind === 'annotation' &&
      (draft.text.trim() !== '' || Boolean(draft.images?.length)),
  );
  const missingScreenshot =
    page !== undefined && readPageScreenshot(pathname) === null;
  const canSave = dirty || missingScreenshot;
  const hasDrafts = Object.keys(drafts).length > 0;
  const canReview = total > 0 || hasDrafts;

  async function handleSave() {
    if (!canSave) {
      return;
    }

    savePageDrafts(pathname);

    if (
      !notes.trim() &&
      images.length === 0 &&
      annotationCount === 0 &&
      !annotationDrafted
    ) {
      setStatus({ tone: 'info', message: 'Nothing to save on this page yet.' });

      return;
    }

    await captureScreenshot();
  }

  /** Saves what is typed first, so the review shows everything on screen. */
  async function handleReview() {
    const saved = hasDrafts ? await saveAllDrafts() : pages;

    if (Object.keys(saved).length > 0) {
      setReviewOpen(true);
    }
  }

  /** First press opens the confirm dialog; pressing the same keys again confirms. */
  function handleClearHotkey(target: 'page' | 'all') {
    if (clearing === target) {
      confirmClear();

      return;
    }

    if (target === 'page' ? page !== undefined : total > 0) {
      setClearing(target);
    }
  }

  function confirmClear() {
    if (clearing === 'page') {
      clearPage(pathname);
    } else if (clearing === 'all') {
      clearAll();
    }

    setClearing(null);
  }

  // Mod+S stays registered (and keeps the browser's "Save page" dialog away) even when there's nothing to save.
  useHotkey('Mod+S', handleSave, { ignoreInputs: false });
  useHotkey('Mod+Enter', handleSave, {
    target: notesRef,
    enabled: canSave,
    ignoreInputs: false,
  });
  useHotkey('Mod+Shift+Enter', handleReview, {
    enabled: canReview,
    ignoreInputs: false,
  });
  useHotkey(CLEAR_PAGE_KEYS, () => handleClearHotkey('page'), {
    ignoreInputs: true,
  });
  useHotkey(CLEAR_ALL_KEYS, () => handleClearHotkey('all'), {
    ignoreInputs: true,
  });

  return (
    <div className='flex flex-col gap-3 p-4'>
      <header className='flex items-start justify-between gap-3'>
        <div className='min-w-0'>
          <h2 className='text-lg font-semibold leading-tight text-foreground'>
            Feedback
          </h2>
          <p className='truncate font-mono text-[0.68rem] text-muted-foreground'>
            {pathname}
          </p>
        </div>
        <Tooltip>
          <FeedbackHintTrigger>
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              aria-label='Collapse feedback panel'
              onClick={() => setPanelOpen(false)}
            >
              <ChevronDown />
            </Button>
          </FeedbackHintTrigger>
          <FeedbackHintContent>
            Collapse<Kbd>{formatForDisplay('Mod+Shift+F')}</Kbd>
          </FeedbackHintContent>
        </Tooltip>
      </header>

      <div className='flex flex-col gap-1.5'>
        <div className='flex items-center justify-between gap-2'>
          <Label htmlFor='feedback-page-notes'>Notes for this page</Label>
          {dirty ? (
            <span className='text-[0.65rem] text-orange-700 dark:text-orange-300'>
              Unsaved
            </span>
          ) : null}
        </div>
        <ImageAttachments
          images={images}
          onImagesChange={(update) =>
            updateDraftImages(
              { kind: 'notes', path: pathname, text: notes, images },
              update,
            )
          }
        >
          <ImageAttachmentsDropzone>
            <Textarea
              ref={notesRef}
              id='feedback-page-notes'
              value={notes}
              placeholder='What should change on this page?'
              className='max-h-48 min-h-28 pb-10'
              onChange={(event) =>
                updateDraft({
                  kind: 'notes',
                  path: pathname,
                  text: event.target.value,
                  images,
                })
              }
            />
            <ImageAttachmentsButton
              size='icon-xs'
              className='absolute bottom-2 left-2'
            />
            <Tooltip>
              <FeedbackHintTrigger className='absolute right-2 bottom-2'>
                <Button
                  type='button'
                  size='xs'
                  disabled={!canSave}
                  onClick={handleSave}
                >
                  <Save />
                  Save
                </Button>
              </FeedbackHintTrigger>
              <FeedbackHintContent>
                {canSave ? 'Save this page' : 'Nothing to save'}
                <Kbd>{formatForDisplay('Mod+S')}</Kbd>
                <Kbd>{formatForDisplay('Mod+Enter')}</Kbd>
              </FeedbackHintContent>
            </Tooltip>
          </ImageAttachmentsDropzone>
          <ImageAttachmentsList />
        </ImageAttachments>
        <p className='text-[0.68rem] text-muted-foreground'>
          {annotationCount === 0
            ? 'No annotations on this page.'
            : `${annotationCount} ${annotationCount === 1 ? 'annotation' : 'annotations'}. Click a pin to edit.`}
        </p>
      </div>

      <Tooltip>
        <FeedbackHintTrigger className='flex'>
          <Button
            type='button'
            size='lg'
            variant='outline'
            aria-pressed={annotating}
            className={cn(
              'w-full',
              annotating &&
                'border-orange-400 bg-orange-400 text-stone-950 hover:bg-orange-300',
            )}
            onClick={() => setAnnotating(!annotating)}
          >
            <MousePointer2 />
            {annotating ? 'Annotating' : 'Annotate'}
          </Button>
        </FeedbackHintTrigger>
        <FeedbackHintContent>
          {annotating ? 'Stop annotating' : 'Add notes to parts of this page'}
          <Kbd>{formatForDisplay('Mod+Shift+A')}</Kbd>
        </FeedbackHintContent>
      </Tooltip>

      {annotating ? (
        <p className='text-[0.68rem] text-muted-foreground'>
          Choose what to annotate in the bar at the top. Links won&apos;t
          navigate while annotating. Press Esc to stop.
        </p>
      ) : null}

      <Tooltip>
        <FeedbackHintTrigger className='flex'>
          <Button
            type='button'
            size='lg'
            className='w-full'
            disabled={!canReview}
            onClick={handleReview}
          >
            <Send />
            Review and send ({total})
          </Button>
        </FeedbackHintTrigger>
        <FeedbackHintContent>
          Choose what goes in each GitHub issue
          <Kbd>{formatForDisplay('Mod+Shift+Enter')}</Kbd>
        </FeedbackHintContent>
      </Tooltip>
      <FeedbackStatusMessage />

      <div className='flex items-center justify-between gap-2 border-t border-border pt-3'>
        <span className='text-xs text-muted-foreground'>
          Saved in this browser only
        </span>
        <DropdownMenu>
          <Tooltip>
            <FeedbackHintTrigger>
              <DropdownMenuTrigger asChild>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  aria-label='More actions'
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
            </FeedbackHintTrigger>
            <FeedbackHintContent>More actions</FeedbackHintContent>
          </Tooltip>
          <DropdownMenuContent
            data-feedback-ui
            data-above-dialogs
            align='end'
            className='z-100 w-auto'
          >
            <DropdownMenuItem
              variant='destructive'
              disabled={!page}
              onSelect={() => setClearing('page')}
            >
              <Eraser />
              Clear this page
              <DropdownMenuShortcut>
                {formatForDisplay(CLEAR_PAGE_KEYS)}
              </DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem
              variant='destructive'
              disabled={total === 0}
              onSelect={() => setClearing('all')}
            >
              <Trash2 />
              Clear all
              <DropdownMenuShortcut>
                {formatForDisplay(CLEAR_ALL_KEYS)}
              </DropdownMenuShortcut>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <AlertDialog
        open={clearing !== null}
        onOpenChange={(open) => !open && setClearing(null)}
      >
        <AlertDialogContent data-feedback-ui size='sm' className='z-100'>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {clearing === 'all' ? 'Clear all feedback?' : 'Clear this page?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {clearing === 'all'
                ? 'Removes every saved note, annotation and screenshot on every page.'
                : `Removes the notes, annotations and screenshot saved for ${pathname}.`}{' '}
              This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant='destructive' onClick={confirmClear}>
              Clear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
