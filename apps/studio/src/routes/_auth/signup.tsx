import { useForm } from '@tanstack/react-form';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { authClient } from '../../lib/auth-client';
import {
  AgentRequestNote,
  agentRequestExpired,
  withAgentRequest,
} from './-components/agent-request';
import { SilentUpdate } from './-components/silent-update';
import { createAuthLayout } from './-layout';
import { signInSearchSchema } from './-sign-in-search';

const SignupLayout = createAuthLayout({
  resource: 'signup',
  name: 'SignupLayout',
  title: 'Create your account.',
  description: 'One place for your workspaces and client applications.',
  footer: (
    <Button variant='link' asChild>
      <Link to='/login' search={true}>
        Already have an account? Sign in
      </Link>
    </Button>
  ),
});

export const Route = createFileRoute('/_auth/signup')({
  validateSearch: signInSearchSchema,
  component: SignupPage,
});

function SignupPage() {
  const navigate = useNavigate();
  const { invitation: token, request: agentRequest } = Route.useSearch();
  const [error, setError] = useState('');
  const [isHydrated, setIsHydrated] = useState(false);
  useEffect(() => setIsHydrated(true), []);
  const form = useForm({
    defaultValues: { name: '', email: '', password: '' },
    validators: {
      onSubmit: z.object({
        name: z.string().trim().min(1, 'Enter your name.'),
        email: z.email(),
        password: z.string().min(12, 'Use at least 12 characters.'),
      }),
    },
    onSubmit: async ({ value }) => {
      setError('');

      try {
        const result = await authClient.signUp.email(
          { ...value, ...withAgentRequest(agentRequest) },
          token ? { headers: { 'x-invitation-token': token } } : undefined,
        );

        if (result.error) {
          setError(
            agentRequest && result.error.status === 400
              ? agentRequestExpired
              : (result.error.message ?? 'Unable to create account.'),
          );

          return;
        }

        // The client is already on its way to the page that asks about the agent.
        if (agentRequest) {
          return;
        }

        await navigate(
          token
            ? { to: '/invitations/$token', params: { token } }
            : { to: '/' },
        );
      } catch {
        setError('Unable to connect. Please try again.');
      }
    },
  });

  return (
    <SignupLayout>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <FieldSet disabled={!isHydrated}>
          <FieldGroup>
            {agentRequest ? <AgentRequestNote /> : null}
            <form.Field name='name'>
              {(field) => (
                <Field data-invalid={field.state.meta.errors.length > 0}>
                  <FieldLabel htmlFor='signup-name'>Your name</FieldLabel>
                  <Input
                    id='signup-name'
                    required
                    autoComplete='name'
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>
            <form.Field name='email'>
              {(field) => (
                <Field data-invalid={field.state.meta.errors.length > 0}>
                  <FieldLabel htmlFor='signup-email'>Email address</FieldLabel>
                  <Input
                    id='signup-email'
                    type='email'
                    required
                    autoComplete='email'
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>
            <form.Field name='password'>
              {(field) => (
                <Field data-invalid={field.state.meta.errors.length > 0}>
                  <FieldLabel htmlFor='signup-password'>Password</FieldLabel>
                  <Input
                    id='signup-password'
                    type='password'
                    minLength={12}
                    required
                    aria-describedby='signup-password-description'
                    autoComplete='new-password'
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldDescription id='signup-password-description'>
                    At least 12 characters.
                  </FieldDescription>
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>
            {error ? (
              <Alert variant='destructive'>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(busy) => (
                <Button type='submit' disabled={busy || !isHydrated}>
                  {busy ? 'Creating account…' : 'Create account'}
                </Button>
              )}
            </form.Subscribe>
          </FieldGroup>
        </FieldSet>
      </form>
      <SilentUpdate ready={isHydrated} />
    </SignupLayout>
  );
}
