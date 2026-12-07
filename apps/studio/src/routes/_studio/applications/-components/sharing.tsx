import { useForm } from '@tanstack/react-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Separator } from '@texivora/ui/components/separator';
import { useState } from 'react';
import { z } from 'zod';
import {
  inviteClient,
  listApplicationAccess,
  revokeApplicationAccess,
} from '../../../../server/functions';

export function SharingPanel({
  applicationId,
  embedded = false,
}: {
  applicationId: string;
  embedded?: boolean;
}) {
  const navigate = useNavigate();

  function onClose() {
    void navigate({ to: '.', search: {} });
  }

  const queryClient = useQueryClient();
  const queryKey = ['application-access', applicationId];
  const access = useQuery({
    queryKey,
    queryFn: () => listApplicationAccess({ data: { applicationId } }),
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isRevoking, setIsRevoking] = useState(false);
  const form = useForm({
    defaultValues: { email: '' },
    validators: { onSubmit: z.object({ email: z.email() }) },
    onSubmit: async ({ value }) => {
      setError('');
      setMessage('');

      try {
        await inviteClient({ data: { applicationId, email: value.email } });
        await queryClient.invalidateQueries({ queryKey });
        form.reset();
        setMessage('Invitation sent. It expires in 48 hours.');
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : 'Unable to send invitation.',
        );
      }
    },
  });

  async function revoke(target: { userId: string } | { invitationId: string }) {
    setIsRevoking(true);
    setError('');

    try {
      await revokeApplicationAccess({ data: { applicationId, ...target } });
      await queryClient.invalidateQueries({ queryKey });
      setMessage('Access revoked.');
    } catch {
      setError('Unable to revoke access. Please try again.');
    } finally {
      setIsRevoking(false);
    }
  }

  return (
    <div className='space-y-5'>
      <p className='text-sm text-muted-foreground'>
        Clients can view this project only. They cannot manage your workspace or
        see other projects.
      </p>
      <Button variant='outline' size='sm' onClick={() => void access.refetch()}>
        Refresh access
      </Button>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <FieldGroup>
          <form.Field name='email'>
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0}>
                <FieldLabel htmlFor='client-email'>Client email</FieldLabel>
                <Input
                  id='client-email'
                  type='email'
                  required
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(busy) => (
              <Button type='submit' disabled={busy}>
                {busy ? 'Sending…' : 'Send invitation'}
              </Button>
            )}
          </form.Subscribe>
        </FieldGroup>
      </form>
      {message ? (
        <Alert role='status'>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant='destructive'>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Separator />
      {access.isPending ? (
        <p role='status'>Loading access…</p>
      ) : access.isError ? (
        <Alert variant='destructive'>
          <AlertDescription>Unable to load access.</AlertDescription>
        </Alert>
      ) : (
        <div className='divide-y'>
          {!access.data.grants.length && !access.data.pending.length && (
            <p className='py-3 text-sm text-muted-foreground'>
              This project has not been shared yet.
            </p>
          )}
          {access.data.grants.map((grant) => (
            <div
              className='flex items-center justify-between gap-3 py-3'
              key={grant.userId}
            >
              <div className='min-w-0'>
                <p className='truncate text-sm'>{grant.email}</p>
                <p className='text-xs text-muted-foreground'>Client access</p>
              </div>
              <Button
                variant='outline'
                size='sm'
                disabled={isRevoking}
                onClick={() => void revoke({ userId: grant.userId })}
              >
                Revoke access
              </Button>
            </div>
          ))}
          {access.data.pending.map((invitation) => (
            <div
              className='flex items-center justify-between gap-3 py-3'
              key={invitation.id}
            >
              <div className='min-w-0'>
                <p className='truncate text-sm'>{invitation.email}</p>
                <p className='text-xs text-muted-foreground'>
                  {new Date(invitation.expiresAt) <= new Date()
                    ? 'Expired invitation'
                    : 'Invitation pending'}
                </p>
              </div>
              <Button
                variant='outline'
                size='sm'
                disabled={isRevoking}
                onClick={() => void revoke({ invitationId: invitation.id })}
              >
                Revoke invitation
              </Button>
            </div>
          ))}
        </div>
      )}
      {!embedded && (
        <Button variant='ghost' onClick={onClose}>
          Close sharing
        </Button>
      )}
    </div>
  );
}
