import { useForm } from '@tanstack/react-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { type ProjectRole, projectRole } from '@texivora/kernel';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { SettingsGroup, SettingsRow } from '@texivora/ui/components/settings';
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
import { projectRoles } from './roles';

/** The people with access, while they load. */
function AccessSkeleton() {
  return (
    <div role='status' aria-label='Loading access' className='divide-y'>
      {['w-44', 'w-36'].map((width) => (
        <SettingsRow key={width}>
          <div className='min-w-0'>
            <div className='flex h-5 items-center'>
              <Skeleton className={cn('h-3.5', width)} />
            </div>
            <div className='flex h-4 items-center'>
              <Skeleton className='h-3 w-56 max-w-full' />
            </div>
          </div>
          <div className='flex flex-wrap gap-2 sm:justify-end'>
            <Skeleton className='h-9 w-32' />
            <Button variant='outline' size='sm' disabled>
              Revoke access
            </Button>
          </div>
        </SettingsRow>
      ))}
    </div>
  );
}

/** Chooses a project role, describing what each one allows. */
function RoleSelect({
  id,
  label,
  value,
  disabled,
  onChange,
}: {
  id?: string;
  label: string;
  value: ProjectRole;
  disabled?: boolean;
  onChange: (role: ProjectRole) => void;
}) {
  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(next) => onChange(projectRole.parse(next))}
    >
      <SelectTrigger id={id} aria-label={label} className='w-32'>
        <SelectValue>{projectRoles[value].label}</SelectValue>
      </SelectTrigger>
      <SelectContent align='end'>
        {projectRole.options.map((role) => (
          <SelectItem key={role} value={role}>
            <div>
              <p>{projectRoles[role].label}</p>
              <p className='text-xs text-muted-foreground'>
                {projectRoles[role].description}
              </p>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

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
  const changeRole = useMutation({
    mutationFn: (change: { userId: string; role: ProjectRole }) =>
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
    defaultValues: { email: '', role: 'viewer' as ProjectRole },
    validators: {
      onSubmit: z.object({ email: z.email(), role: projectRole }),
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
    <div className='space-y-5'>
      <SettingsGroup>
        <SettingsRow>
          <FieldContent>
            <p className='text-sm font-medium'>Project access</p>
            <FieldDescription>
              Each person's role decides what they can change in this project.
              Only you share it and change its settings, and nobody you invite
              can manage your workspace or see other projects.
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
                  <FieldLabel htmlFor='client-email'>
                    Invite by email
                  </FieldLabel>
                  <FieldDescription>
                    Invite someone to this project with a role.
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
                    <form.Field name='role'>
                      {(role) => (
                        <RoleSelect
                          label='Invitation role'
                          value={role.state.value}
                          onChange={role.handleChange}
                        />
                      )}
                    </form.Field>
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
          <AccessSkeleton />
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
                  <p className='text-xs text-muted-foreground'>
                    {projectRoles[grant.role].description}
                  </p>
                </div>
                <div className='flex flex-wrap gap-2 sm:justify-end'>
                  <RoleSelect
                    label={`Role of ${grant.email}`}
                    value={grant.role}
                    disabled={changeRole.isPending || isRevoking}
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
                    {` · ${projectRoles[invitation.role].label}`}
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
  );
}
