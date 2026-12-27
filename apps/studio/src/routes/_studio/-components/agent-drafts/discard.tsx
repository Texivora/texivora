import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { type DiscardedDraft, discardDraft } from '../../-utils/agent-drafts';
import { notify } from '../../-utils/notify';

/** Deletes a draft, once the person confirms it. */
export function DiscardDraft({
  draft,
  onDiscarded,
}: {
  draft: DiscardedDraft;
  onDiscarded?: () => void;
}) {
  const { agent, change, name } = draft;
  const client = useQueryClient();
  const what = change === 'theme' ? 'theme changes' : name;
  const discard = useMutation({
    mutationFn: () => discardDraft(draft, client),
    onSuccess: () => {
      notify.success(`Discarded ${what}`);
      onDiscarded?.();
    },
    onError: (cause) => notify.error('Not discarded', cause.message),
  });

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type='button'
          size='sm'
          variant='ghost'
          disabled={discard.isPending}
        >
          {discard.isPending && <Spinner />}
          Discard
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Discard {what}?</AlertDialogTitle>
          <AlertDialogDescription>
            What {agent} made is deleted. You cannot get it back.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => discard.mutate()}>
            Discard
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
