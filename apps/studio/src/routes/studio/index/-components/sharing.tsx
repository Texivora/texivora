import { useForm } from '@tanstack/react-form';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useState } from 'react';

import { z } from 'zod';

import { inviteClient, listApplicationAccess, revokeApplicationAccess } from '../../../../server/functions';

import { Button } from '@management-platform/ui/components/button';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@management-platform/ui/components/card';

import { Field, FieldError, FieldGroup, FieldLabel } from '@management-platform/ui/components/field';

import { Input } from '@management-platform/ui/components/input';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

import { Separator } from '@management-platform/ui/components/separator';

export function SharingPanel({
  applicationId,
  name,
  actorId,
  onClose,
}: {
  applicationId: string;
  name: string;
  actorId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const queryKey = ['application-access', actorId, applicationId];
  const access = useQuery({ queryKey, queryFn: () => listApplicationAccess({ data: { applicationId } }) });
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
        setError(cause instanceof Error ? cause.message : 'Unable to send invitation.');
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
    <Card role="region" aria-label="Application sharing" className="mt-8 max-w-xl">
      <CardHeader>
        <CardTitle>
          <h2>Share {name}</h2>
        </CardTitle>
        <CardDescription>
          Clients can view this application only. They cannot manage your workspace or see other applications.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <Button variant="outline" size="sm" onClick={() => void access.refetch()}>
          Refresh access
        </Button>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <FieldGroup>
            <form.Field name="email">
              {(field) => (
                <Field data-invalid={field.state.meta.errors.length > 0}>
                  <FieldLabel htmlFor="client-email">Client email</FieldLabel>
                  <Input
                    id="client-email"
                    type="email"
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
                <Button type="submit" disabled={busy}>
                  {busy ? 'Sending…' : 'Send invitation'}
                </Button>
              )}
            </form.Subscribe>
          </FieldGroup>
        </form>
        {message ? (
          <Alert role="status">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        ) : null}
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <Separator />
        {access.isPending ? (
          <p role="status">Loading access…</p>
        ) : access.isError ? (
          <Alert variant="destructive">
            <AlertDescription>Unable to load access.</AlertDescription>
          </Alert>
        ) : (
          <div className="divide-y">
            {access.data.grants.map((grant) => (
              <div className="flex items-center justify-between gap-3 py-3" key={grant.userId}>
                <div className="min-w-0">
                  <p className="truncate text-sm">{grant.email}</p>
                  <p className="text-xs text-muted-foreground">Client access</p>
                </div>
                <Button variant="outline" size="sm" disabled={isRevoking} onClick={() => void revoke({ userId: grant.userId })}>
                  Revoke access
                </Button>
              </div>
            ))}
            {access.data.pending.map((invitation) => (
              <div className="flex items-center justify-between gap-3 py-3" key={invitation.id}>
                <div className="min-w-0">
                  <p className="truncate text-sm">{invitation.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(invitation.expiresAt) <= new Date() ? 'Expired invitation' : 'Invitation pending'}
                  </p>
                </div>
                <Button variant="outline" size="sm" disabled={isRevoking} onClick={() => void revoke({ invitationId: invitation.id })}>
                  Revoke invitation
                </Button>
              </div>
            ))}
          </div>
        )}
        <Button variant="ghost" onClick={onClose}>
          Close sharing
        </Button>
      </CardContent>
    </Card>
  );
}
