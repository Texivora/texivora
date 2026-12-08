import { useForm } from '@tanstack/react-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { SettingsGroup, SettingsRow } from '@texivora/ui/components/settings';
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
      <SettingsGroup>
        <SettingsRow>
          <FieldContent>
            <p className='text-sm font-medium'>Project access</p>
            <FieldDescription>
              Clients can view this project only. They cannot manage your
              workspace or see other projects.
            </FieldDescription>
          </FieldContent>
          <div className='flex sm:justify-end'>
            <Button
              variant='outline'
              size='sm'
              onClick={() => void access.refetch()}
            >
              Refresh access
            </Button>
          </div>
        </SettingsRow>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name='email'>
            {(field) => (
              <SettingsRow data-invalid={field.state.meta.errors.length > 0}>
                <FieldContent>
                  <FieldLabel htmlFor='client-email'>Client email</FieldLabel>
                  <FieldDescription>
                    Invite someone to view this project.
                  </FieldDescription>
                </FieldContent>
                <div className='space-y-2'>
                  <div className='flex flex-wrap gap-2'>
                    <Input
                      className='min-w-0 flex-1'
                      id='client-email'
                      type='email'
                      required
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                    />
                    <form.Subscribe selector={(state) => state.isSubmitting}>
                      {(busy) => (
                        <Button type='submit' disabled={busy}>
                          {busy ? 'Sending…' : 'Send invitation'}
                        </Button>
                      )}
                    </form.Subscribe>
                  </div>
                  <FieldError errors={field.state.meta.errors} />
                </div>
              </SettingsRow>
            )}
          </form.Field>
        </form>
        {access.isPending ? (
          <p role='status' className='p-4'>
            Loading access…
          </p>
        ) : access.isError ? (
          <Alert variant='destructive'>
            <AlertDescription>Unable to load access.</AlertDescription>
          </Alert>
        ) : (
          <div className='divide-y'>
            {!access.data.grants.length && !access.data.pending.length && (
              <p className='p-4 text-sm text-muted-foreground'>
                This project has not been shared yet.
              </p>
            )}
            {access.data.grants.map((grant) => (
              <SettingsRow key={grant.userId}>
                <div className='min-w-0'>
                  <p className='truncate text-sm'>{grant.email}</p>
                  <p className='text-xs text-muted-foreground'>Client access</p>
                </div>
                <div className='flex sm:justify-end'>
                  <Button
                    variant='outline'
                    size='sm'
                    disabled={isRevoking}
                    onClick={() => void revoke({ userId: grant.userId })}
                  >
                    Revoke access
                  </Button>
                </div>
              </SettingsRow>
            ))}
            {access.data.pending.map((invitation) => (
              <SettingsRow key={invitation.id}>
                <div className='min-w-0'>
                  <p className='truncate text-sm'>{invitation.email}</p>
                  <p className='text-xs text-muted-foreground'>
                    {new Date(invitation.expiresAt) <= new Date()
                      ? 'Expired invitation'
                      : 'Invitation pending'}
                  </p>
                </div>
                <div className='flex sm:justify-end'>
                  <Button
                    variant='outline'
                    size='sm'
                    disabled={isRevoking}
                    onClick={() => void revoke({ invitationId: invitation.id })}
                  >
                    Revoke invitation
                  </Button>
                </div>
              </SettingsRow>
            ))}
          </div>
        )}
      </SettingsGroup>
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
      {!embedded && (
        <Button variant='ghost' onClick={onClose}>
          Close sharing
        </Button>
      )}
    </div>
  );
}
