import { useForm } from '@tanstack/react-form';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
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

const LoginLayout = createAuthLayout({
  resource: 'login',
  name: 'LoginLayout',
  title: 'Welcome back.',
  description: 'Sign in to your Studio.',
  footer: (
    <Button variant='link' asChild>
      <Link to='/signup' search={true}>
        New here? Create an account
      </Link>
    </Button>
  ),
});

export const Route = createFileRoute('/_auth/login')({
  validateSearch: signInSearchSchema,
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { invitation: token, request: agentRequest } = Route.useSearch();
  const [error, setError] = useState('');
  const [isHydrated, setIsHydrated] = useState(false);
  useEffect(() => setIsHydrated(true), []);
  const form = useForm({
    defaultValues: { email: '', password: '' },
    validators: {
      onSubmit: z.object({
        email: z.email(),
        password: z.string().min(1, 'Enter your password.'),
      }),
    },
    onSubmit: async ({ value }) => {
      setError('');

      try {
        const result = await authClient.signIn.email({
          ...value,
          ...withAgentRequest(agentRequest),
        });

        if (result.error) {
          setError(
            agentRequest && result.error.status === 400
              ? agentRequestExpired
              : (result.error.message ?? 'Unable to sign in.'),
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
    <LoginLayout>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <FieldSet disabled={!isHydrated}>
          <FieldGroup>
            {agentRequest ? <AgentRequestNote /> : null}
            <form.Field name='email'>
              {(field) => (
                <Field data-invalid={field.state.meta.errors.length > 0}>
                  <FieldLabel htmlFor='login-email'>Email address</FieldLabel>
                  <Input
                    id='login-email'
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
                  <div className='flex items-center justify-between gap-2'>
                    <FieldLabel htmlFor='login-password'>Password</FieldLabel>
                    <Button
                      variant='link'
                      size='sm'
                      asChild
                      className='h-auto p-0 font-normal text-muted-foreground'
                    >
                      <Link to='/forgot-password'>Forgot password?</Link>
                    </Button>
                  </div>
                  <Input
                    id='login-password'
                    type='password'
                    required
                    autoComplete='current-password'
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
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
                  {busy ? 'Signing in…' : 'Sign in'}
                </Button>
              )}
            </form.Subscribe>
          </FieldGroup>
        </FieldSet>
      </form>
      <SilentUpdate ready={isHydrated} />
    </LoginLayout>
  );
}
