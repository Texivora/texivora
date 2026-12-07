import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import { Textarea } from '@texivora/ui/components/textarea';
import { useId, useState } from 'react';
import {
  createNote,
  type listNotes,
  updateNote,
} from '../../../../server/functions';

export function NoteForm({
  applicationId,
  installationId,
  note,
}: {
  applicationId: string;
  installationId: string;
  note?: Awaited<ReturnType<typeof listNotes>>['items'][number];
}) {
  const id = useId();
  const client = useQueryClient();
  const [draft, setDraft] = useState({
    title: note?.title ?? '',
    body: note?.body ?? '',
    revision: note?.revision ?? 1,
  });
  const save = useMutation({
    mutationFn: () =>
      note
        ? updateNote({
            data: {
              applicationId,
              installationId,
              value: {
                id: note.id,
                title: draft.title,
                body: draft.body,
                expectedRevision: draft.revision,
              },
            },
          })
        : createNote({
            data: {
              applicationId,
              installationId,
              value: { title: draft.title, body: draft.body },
            },
          }),
    onSuccess: async (saved) => {
      setDraft(
        note
          ? { title: saved.title, body: saved.body, revision: saved.revision }
          : { title: '', body: '', revision: 1 },
      );
      await client.invalidateQueries({
        queryKey: ['notes', applicationId, installationId],
      });
    },
  });

  return (
    <form
      aria-label={note ? `Edit ${note.title}` : 'New note'}
      className='space-y-3'
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <div className='space-y-1'>
        <Label htmlFor={`${id}-title`}>Title</Label>
        <Input
          id={`${id}-title`}
          required
          maxLength={200}
          value={draft.title}
          onChange={(event) =>
            setDraft({ ...draft, title: event.target.value })
          }
        />
      </div>
      <div className='space-y-1'>
        <Label htmlFor={`${id}-body`}>Body</Label>
        <Textarea
          id={`${id}-body`}
          maxLength={100_000}
          value={draft.body}
          onChange={(event) => setDraft({ ...draft, body: event.target.value })}
        />
      </div>
      {save.isError && (
        <p role='alert' className='text-sm text-destructive'>
          Could not save this note. Your draft is kept. The note or your access
          may have changed.
        </p>
      )}
      {save.isSuccess && (
        <p role='status' className='text-sm text-muted-foreground'>
          Note saved.
        </p>
      )}
      <Button type='submit' disabled={save.isPending || !draft.title.trim()}>
        {save.isPending ? 'Saving…' : note ? 'Save changes' : 'Create note'}
      </Button>
    </form>
  );
}
