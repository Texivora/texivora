import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { createFileRoute, Link, useHydrated } from '@tanstack/react-router';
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
import { z } from 'zod';
import { authClient } from '../../lib/auth-client';
import { createAuthLayout } from './-layout';

const ForgotPasswordLayout = createAuthLayout({
  resource: 'forgotPassword',
  name: 'ForgotPasswordLayout',
  title: 'Reset your password.',
  description: 'We’ll email you a link to choose a new one.',
  footer: (
    <Button variant='link' asChild>
      <Link to='/login'>Back to sign in</Link>
    </Button>
  ),
});

export const Route = createFileRoute('/_auth/forgot-password')({
  component: ForgotPasswordPage,
});

/**
 * Asks for a password reset link. The answer is the same whether or not
 * the address has an account, so it cannot be used to find accounts.
 */
async function requestReset(email: string) {
  const result = await authClient
    .requestPasswordReset({
      email,
      redirectTo: `${window.location.origin}/reset-password`,
    })
    .catch(() => null);

  if (!result) {
    throw new Error('Unable to connect. Please try again.');
  }

  if (result.error) {
    throw new Error(
      result.error.status === 429
        ? 'Too many requests. Try again in a minute.'
        : (result.error.message ?? 'Unable to send the link.'),
    );
  }
}

function ForgotPasswordPage() {
  const hydrated = useHydrated();
  const request = useMutation({ mutationFn: requestReset });
  const form = useForm({
    defaultValues: { email: '' },
    validators: { onSubmit: z.object({ email: z.email() }) },
    onSubmit: ({ value }) => request.mutateAsync(value.email).catch(() => {}),
  });

  if (request.isSuccess) {
    return (
      <ForgotPasswordLayout>
        <div className='space-y-4 text-sm'>
          <p role='status'>
            If an account uses {request.variables}, it has an email with a link
            to choose a new password. The link works once, for an hour.
          </p>
          {import.meta.env.DEV && (
            <p className='text-muted-foreground'>
              Local email isn’t sent. Find it under Email in the{' '}
              <a
                href='/cdn-cgi/local/explorer'
                target='_blank'
                rel='noreferrer'
                className='underline underline-offset-4'
              >
                Local Explorer
              </a>
              .
            </p>
          )}
          <Button
            type='button'
            variant='outline'
            className='w-full'
            onClick={() => request.reset()}
          >
            Use another address
          </Button>
        </div>
      </ForgotPasswordLayout>
    );
  }

  return (
    <ForgotPasswordLayout>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <FieldSet disabled={!hydrated}>
          <FieldGroup>
            <form.Field name='email'>
              {(field) => (
                <Field data-invalid={field.state.meta.errors.length > 0}>
                  <FieldLabel htmlFor='forgot-email'>Email address</FieldLabel>
                  <Input
                    id='forgot-email'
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
            {request.error && (
              <Alert variant='destructive'>
                <AlertDescription>{request.error.message}</AlertDescription>
              </Alert>
            )}
            <Button type='submit' disabled={request.isPending || !hydrated}>
              {request.isPending ? 'Sending link…' : 'Email me a link'}
            </Button>
          </FieldGroup>
        </FieldSet>
      </form>
    </ForgotPasswordLayout>
  );
}
