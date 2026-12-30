import { useForm } from '@tanstack/react-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  ActionRow,
  ActionRowAction,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { FieldError } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { SettingsGroup } from '@texivora/ui/components/settings';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { useState } from 'react';
import { z } from 'zod';
import {
  changeApplicationRole,
  inviteToProject,
  listApplicationAccess,
  revokeApplicationAccess,
} from '../../../../server/functions';
import { WorkspacePlugins } from '../../-components/plugins/studio-plugins';
import {
  PersonRoleChoice,
  PersonRoleName,
  PersonRoleSummary,
} from './person-role';

/** The people with access, while they load. */
function AccessSkeleton() {
  return (
    <div role='status' aria-label='Loading access' className='divide-y'>
      {['w-44', 'w-36'].map((width) => (
        <ActionRow key={width}>
          <ActionRowTitle>
            <Skeleton className={cn('my-0.75 h-3.5', width)} />
          </ActionRowTitle>
          <ActionRowDescription>
            <Skeleton className='my-0.5 h-3 w-56 max-w-full' />
          </ActionRowDescription>
          <ActionRowAction>
            <Skeleton className='h-9 w-36' />
            <Button variant='outline' size='sm' disabled>
              Revoke access
            </Button>
          </ActionRowAction>
        </ActionRow>
      ))}
    </div>
  );
}

export function SharingPanel({
  workspaceId,
  applicationId,
  embedded = false,
}: {
  workspaceId: string;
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
  const changeRole = useMutation({
    mutationFn: (change: { userId: string; role: string }) =>
      changeApplicationRole({ data: { applicationId, ...change } }),
    onMutate: () => {
      setError('');
      setMessage('');
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
      setMessage('Role changed.');
    },
    onError: () => setError('Unable to change the role. Please try again.'),
  });
  const form = useForm({
    defaultValues: { email: '', role: '' },
    validators: {
      onSubmit: z.object({
        email: z.email(),
        role: z.string().min(1, 'Choose a role.'),
      }),
    },
    onSubmit: async ({ value }) => {
      setError('');
      setMessage('');

      try {
        await inviteToProject({
          data: { applicationId, email: value.email, role: value.role },
        });
        await queryClient.invalidateQueries({ queryKey });
        form.reset({ email: '', role: value.role });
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
    <WorkspacePlugins workspaceId={workspaceId}>
      <div className='space-y-5'>
        <SettingsGroup>
          <ActionRow>
            <ActionRowTitle>Project access</ActionRowTitle>
            <ActionRowDescription>
              Each person's role decides what they can change in this project.
              Only you share it and change its settings, and nobody you invite
              can manage your workspace or see other projects.
            </ActionRowDescription>
            <ActionRowAction>
              <Button
                variant='outline'
                size='sm'
                onClick={() => void access.refetch()}
              >
                Refresh access
              </Button>
            </ActionRowAction>
          </ActionRow>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void form.handleSubmit();
            }}
          >
            <form.Field name='email'>
              {(field) => (
                <ActionRow>
                  <ActionRowTitle controlId='client-email'>
                    Invite by email
                  </ActionRowTitle>
                  <ActionRowDescription>
                    Invite someone to this project with a role.
                  </ActionRowDescription>
                  <ActionRowAction
                    problem={field.state.meta.errors[0]?.message}
                  >
                    <Input
                      className='w-full'
                      id='client-email'
                      type='email'
                      required
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                    />
                    <form.Field name='role'>
                      {(role) => (
                        <div className='flex flex-col gap-2'>
                          <PersonRoleChoice
                            workspaceId={workspaceId}
                            label='Invitation role'
                            role={role.state.value || undefined}
                            isDisabled={false}
                            onChange={role.handleChange}
                          />
                          <FieldError errors={role.state.meta.errors} />
                        </div>
                      )}
                    </form.Field>
                    <form.Subscribe selector={(state) => state.isSubmitting}>
                      {(busy) => (
                        <Button type='submit' disabled={busy}>
                          {busy ? 'Sending…' : 'Send invitation'}
                        </Button>
                      )}
                    </form.Subscribe>
                  </ActionRowAction>
                </ActionRow>
              )}
            </form.Field>
          </form>
          {access.isPending ? (
            <AccessSkeleton />
          ) : access.isError ? (
            <Alert variant='destructive'>
              <AlertDescription>Unable to load access.</AlertDescription>
            </Alert>
          ) : (
            <div className='divide-y'>
              {!access.data.grants.length && !access.data.pending.length && (
                <ActionRow>
                  <ActionRowTitle isMuted>
                    This project has not been shared yet.
                  </ActionRowTitle>
                </ActionRow>
              )}
              {access.data.grants.map((grant) => (
                <ActionRow key={grant.userId}>
                  <ActionRowTitle>{grant.email}</ActionRowTitle>
                  <ActionRowDescription>
                    <PersonRoleSummary
                      workspaceId={workspaceId}
                      role={grant.role}
                    />
                  </ActionRowDescription>
                  <ActionRowAction>
                    <PersonRoleChoice
                      workspaceId={workspaceId}
                      label={`Role of ${grant.email}`}
                      role={grant.role}
                      isDisabled={changeRole.isPending || isRevoking}
                      onChange={(role) =>
                        changeRole.mutate({ userId: grant.userId, role })
                      }
                    />
                    <Button
                      variant='outline'
                      size='sm'
                      disabled={isRevoking}
                      onClick={() => void revoke({ userId: grant.userId })}
                    >
                      Revoke access
                    </Button>
                  </ActionRowAction>
                </ActionRow>
              ))}
              {access.data.pending.map((invitation) => (
                <ActionRow key={invitation.id}>
                  <ActionRowTitle>{invitation.email}</ActionRowTitle>
                  <ActionRowDescription>
                    {new Date(invitation.expiresAt) <= new Date()
                      ? 'Expired invitation'
                      : 'Invitation pending'}
                    {' · '}
                    <PersonRoleName
                      workspaceId={workspaceId}
                      role={invitation.role}
                    />
                  </ActionRowDescription>
                  <ActionRowAction>
                    <Button
                      variant='outline'
                      size='sm'
                      disabled={isRevoking}
                      onClick={() =>
                        void revoke({ invitationId: invitation.id })
                      }
                    >
                      Revoke invitation
                    </Button>
                  </ActionRowAction>
                </ActionRow>
              ))}
            </div>
          )}
        </SettingsGroup>
        {message ? (
          <Alert variant='success' role='status'>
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
    </WorkspacePlugins>
  );
}
