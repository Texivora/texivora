import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { type ComponentProps, useState } from 'react';
import {
  type DiscardedDraft,
  discardDraft,
  draftSubject,
} from '../../-utils/agent-drafts';
import { notify } from '../../-utils/notify';

type DiscardProps = { draft: DiscardedDraft; onDiscarded?: () => void };

/** Deletes a draft, once the person confirms it. */
export function DiscardDraft(props: DiscardProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type='button'
        size='sm'
        variant='ghost'
        onClick={() => setOpen(true)}
      >
        Discard
      </Button>
      <DiscardDraftDialog {...props} open={open} onOpenChange={setOpen} />
    </>
  );
}

/** Asks whether to delete a draft, for a menu or a button elsewhere. */
export function DiscardDraftDialog({
  draft,
  onDiscarded,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: DiscardProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
} & Pick<ComponentProps<typeof AlertDialogContent>, 'onCloseAutoFocus'>) {
  const { agent } = draft;
  const client = useQueryClient();
  const what = draftSubject(draft);
  const discard = useMutation({
    mutationFn: () => discardDraft(draft, client),
    onSuccess: () => {
      onOpenChange(false);
      notify.success(`Discarded ${what}`);
      onDiscarded?.();
    },
    onError: (cause) => notify.error('Not discarded', cause.message),
  });

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Discard {what}?</AlertDialogTitle>
          <AlertDialogDescription>
            What {agent} made is deleted. You cannot get it back.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button disabled={discard.isPending} onClick={() => discard.mutate()}>
            {discard.isPending && <Spinner />}
            Discard
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
