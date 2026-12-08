import { useForm } from '@tanstack/react-form';
import { workspaceInput } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { FieldError } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Check, X } from 'lucide-react';
import type { z } from 'zod';
import { workspaceFormOptions } from './workspace-options';

export function CreationWorkspaceInput({
  pending,
  onCreate,
  onCancel,
}: {
  pending: boolean;
  onCreate: (value: z.infer<typeof workspaceInput>) => void;
  onCancel: () => void;
}) {
  const form = useForm({
    ...workspaceFormOptions,
    onSubmit: ({ value }) => onCreate(value),
  });

  return (
    <form
      className='relative h-8 w-52 shrink-0'
      noValidate
      aria-label='Create workspace'
      onSubmit={(event) => {
        event.preventDefault();

        if (!pending) {
          void form.handleSubmit();
        }
      }}
    >
      <form.Field name='name'>
        {(field) => (
          <div>
            <div
              role='group'
              aria-label='New workspace'
              className='flex h-8 w-full items-center rounded-md border bg-background focus-within:ring-2 focus-within:ring-ring'
            >
              <Input
                aria-label='Workspace name'
                placeholder='Workspace name'
                autoFocus
                required
                maxLength={100}
                disabled={pending}
                className='h-full min-w-0 flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0'
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
              <Button
                type='button'
                variant='ghost'
                size='icon-sm'
                aria-label='Cancel workspace'
                disabled={pending}
                onMouseDown={(event) => event.preventDefault()}
                onClick={onCancel}
              >
                <X className='size-4' />
              </Button>
              <Button
                type='submit'
                variant='ghost'
                size='icon-sm'
                aria-label='Create workspace'
                disabled={pending}
              >
                <Check className='size-4' />
              </Button>
            </div>
            <FieldError
              className='absolute top-full left-0 w-full text-xs leading-4'
              errors={field.state.meta.errors}
            />
          </div>
        )}
      </form.Field>
    </form>
  );
}
