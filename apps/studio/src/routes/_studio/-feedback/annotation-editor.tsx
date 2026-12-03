import { formatForDisplay, useHotkey } from '@tanstack/react-hotkeys';
import { Button } from '@texivora/ui/components/button';
import { FocusScope } from '@texivora/ui/components/focus-scope';
import { Kbd } from '@texivora/ui/components/kbd';
import { Textarea } from '@texivora/ui/components/textarea';
import { motion, useReducedMotion } from 'motion/react';
import { useRef } from 'react';
import { useFeedback } from './context';
import {
  ImageAttachments,
  ImageAttachmentsButton,
  ImageAttachmentsDropzone,
  ImageAttachmentsList,
} from './image-attachments';
import { getAnnotationDraftKey } from './lib/drafts';
import type {
  AnnotationDraft,
  FeedbackDraft,
  FeedbackImage,
} from './lib/types';

/**
 * Inline note box anchored under the clicked element (or pin). Typing is kept as
 * a draft, so closing with Esc or navigating away keeps it; Cancel discards it.
 */
export function AnnotationEditor({
  draft,
  onDismiss,
  onClose,
}: {
  draft: AnnotationDraft;
  /** Escape: closes the note but keeps what was typed and selected. */
  onDismiss: () => void;
  onClose: () => void;
}) {
  const {
    pages,
    drafts,
    updateDraft,
    updateDraftImages,
    discardDraft,
    saveAnnotation,
    deleteAnnotation,
    captureScreenshot,
  } = useFeedback();
  const reduceMotion = useReducedMotion();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const page = pages[draft.path];
  const draftKey = getAnnotationDraftKey(
    draft.path,
    draft.annotationId,
    draft.selector,
  );
  const note = drafts[draftKey]?.text ?? draft.note;
  const savedImages = page?.annotations.find(
    (item) => item.id === draft.annotationId,
  )?.images;
  const images = drafts[draftKey]?.images ?? savedImages ?? [];
  const canSave = Boolean(note.trim()) || images.length > 0;

  function toDraft(text: string, nextImages: FeedbackImage[]): FeedbackDraft {
    return {
      kind: 'annotation',
      path: draft.path,
      annotationId: draft.annotationId,
      selector: draft.selector,
      label: draft.label,
      createdAt: draft.createdAt,
      text,
      images: nextImages,
    };
  }

  async function handleSave() {
    const now = Date.now();

    saveAnnotation(draft.path, {
      id: draft.annotationId ?? crypto.randomUUID(),
      selector: draft.selector,
      label: draft.label,
      note: note.trim(),
      images,
      createdAt: draft.createdAt ?? now,
      updatedAt: now,
    });
    onClose();
    await captureScreenshot();
  }

  useHotkey('Mod+Enter', handleSave, {
    target: textareaRef,
    enabled: canSave,
    ignoreInputs: false,
  });

  async function handleDelete() {
    if (!draft.annotationId) {
      return;
    }

    const hasOtherFeedback =
      Boolean(page?.notes.trim()) ||
      Boolean(page?.images?.length) ||
      (page?.annotations.length ?? 0) > 1;

    deleteAnnotation(draft.path, draft.annotationId);
    onClose();

    if (hasOtherFeedback) {
      await captureScreenshot();
    }
  }

  return (
    <FocusScope asChild onUnmountAutoFocus={(event) => event.preventDefault()}>
      <motion.div
        data-feedback-ui
        data-above-dialogs='active'
        role='dialog'
        aria-label={draft.annotationId ? 'Edit annotation' : 'New annotation'}
        initial={reduceMotion ? false : { opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.15 }}
        className='pointer-events-auto absolute z-75 w-80 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-2xl'
        style={{ top: draft.top, left: draft.left }}
        // The hotkey manager leaves Escape to the dialog that has focus.
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
            event.stopPropagation();
            onDismiss();
          }
        }}
      >
        <p
          className='truncate text-[0.68rem] text-muted-foreground'
          title={draft.selector}
        >
          {draft.label}
        </p>
        <ImageAttachments
          images={images}
          onImagesChange={(update) =>
            updateDraftImages(toDraft(note, images), update)
          }
        >
          <ImageAttachmentsDropzone className='mt-2'>
            <Textarea
              ref={textareaRef}
              autoFocus
              value={note}
              aria-label='Annotation note'
              placeholder='What should change here?'
              className='max-h-48 min-h-20'
              onChange={(event) =>
                updateDraft(toDraft(event.target.value, images))
              }
            />
          </ImageAttachmentsDropzone>
          <ImageAttachmentsList className='mt-2' />
          <div className='mt-2 flex items-center justify-between gap-2'>
            <div className='flex items-center gap-1'>
              {draft.annotationId ? (
                <Button
                  type='button'
                  variant='destructive'
                  size='sm'
                  onClick={handleDelete}
                >
                  Delete
                </Button>
              ) : null}
              <ImageAttachmentsButton />
            </div>
            <div className='flex items-center gap-1'>
              <Button
                type='button'
                variant='ghost'
                size='sm'
                onClick={() => {
                  discardDraft(draftKey);
                  onClose();
                }}
              >
                Cancel
              </Button>
              <Button
                type='button'
                size='sm'
                disabled={!canSave}
                onClick={handleSave}
              >
                Save note
                <Kbd className='h-4 bg-primary-foreground/15 text-primary-foreground'>
                  {formatForDisplay('Mod+Enter')}
                </Kbd>
              </Button>
            </div>
          </div>
        </ImageAttachments>
      </motion.div>
    </FocusScope>
  );
}
