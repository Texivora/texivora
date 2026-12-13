import { useMutation } from '@tanstack/react-query';
import type { PartKind } from '@texivora/kernel';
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
import { applicationQueryOptions } from '../../../-utils/queries';
import { archivePartMutationOptions } from '../../-utils/part-mutations';

type ArchivedPart = {
  id: string;
  kind: PartKind;
  name: string;
  revision: number;
};

const consequences = {
  web: 'Its site goes offline. Its pages and releases are kept.',
  mobile: 'Its pages are kept.',
  extension: 'Its pages are kept.',
  backend: 'Its data is kept.',
  content: 'Its content is kept.',
} satisfies Record<PartKind, string>;

/** Confirms archiving a part, which keeps its data and can be undone. */
export function ArchivePart({
  projectId,
  part,
  onClose,
  onArchived,
}: {
  projectId: string;
  part: ArchivedPart;
  /** Closes the dialog without archiving. */
  onClose: () => void;
  /** Runs once the part is archived, instead of onClose. */
  onArchived: () => void;
}) {
  const mutation = useMutation({
    ...archivePartMutationOptions(),
    // The project list must show the part archived before Studio moves on.
    onSuccess: async (_data, _variables, _result, { client }) => {
      await client.invalidateQueries({
        queryKey: applicationQueryOptions().queryKey,
      });
      onArchived();
    },
  });

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) {
          onClose();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Archive {part.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            {consequences[part.kind]} Restore it any time from Add to project.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.isError && (
          <p role='alert' className='text-sm text-destructive'>
            {mutation.error instanceof Error
              ? mutation.error.message
              : 'Unable to archive this part.'}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={mutation.isPending}
            onClick={(event) => {
              event.preventDefault();
              mutation.mutate({
                data: {
                  projectId,
                  partId: part.id,
                  expectedRevision: part.revision,
                },
              });
            }}
          >
            Archive
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
