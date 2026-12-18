import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import {
  createFileRoute,
  Link,
  useHydrated,
  useLocation,
} from '@tanstack/react-router';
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
import { useEffect } from 'react';
import { z } from 'zod';
import { authClient } from '../../lib/auth-client';
import { createAuthLayout } from './-layout';

const ResetPasswordLayout = createAuthLayout({
  resource: 'resetPassword',
  name: 'ResetPasswordLayout',
  title: 'Choose a new password.',
  description: 'Every device signed in to your account will be signed out.',
  footer: (
    <Button variant='link' asChild>
      <Link to='/login'>Back to sign in</Link>
    </Button>
  ),
});

// The emailed link carries its token in the fragment, which browsers never
// send to a server or put in a referrer. It moves to this tab's storage at
// once, so it stays out of history and shared addresses too.
const tokenKey = 'studio-password-reset';
const passwords = z
  .object({
    password: z
      .string()
      .min(12, 'Use at least 12 characters.')
      .max(128, 'Use 128 characters or fewer.'),
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, {
    path: ['confirm'],
    message: 'The passwords don’t match.',
  });

export const Route = createFileRoute('/_auth/reset-password')({
  component: ResetPasswordPage,
});

function storedToken() {
  try {
    return sessionStorage.getItem(tokenKey);
  } catch {
    return null;
  }
}

function linkToken(hash: string) {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('token');

  return token && token.length <= 200 ? token : null;
}

function forgetToken() {
  try {
    sessionStorage.removeItem(tokenKey);
  } catch {
    // Nothing was kept.
  }
}

/** An error the reset link's token caused: it expired or was used. */
class ExpiredLinkError extends Error {}

async function resetPassword({
  token,
  password,
}: {
  token: string;
  password: string;
}) {
  const result = await authClient
    .resetPassword({ token, newPassword: password })
    .catch(() => null);

  if (!result) {
    throw new Error('Unable to connect. Please try again.');
  }

  if (result.error?.code === 'INVALID_TOKEN') {
    throw new ExpiredLinkError();
  }

  if (result.error) {
    throw new Error(
      result.error.status === 429
        ? 'Too many requests. Try again in a minute.'
        : (result.error.message ?? 'Unable to change the password.'),
    );
  }

  forgetToken();
}

function ResetPasswordPage() {
  const hash = useLocation({ select: (location) => location.hash });
  const navigate = Route.useNavigate();
  const hydrated = useHydrated();
  const reset = useMutation({ mutationFn: resetPassword });
  const fromLink = hydrated ? linkToken(hash) : null;
  const token = fromLink ?? (hydrated ? storedToken() : null);
  const form = useForm({
    defaultValues: { password: '', confirm: '' },
    validators: { onSubmit: passwords },
    onSubmit: ({ value }) =>
      token
        ? reset.mutateAsync({ token, password: value.password }).catch(() => {})
        : undefined,
  });

  useEffect(() => {
    if (fromLink) {
      try {
        sessionStorage.setItem(tokenKey, fromLink);
      } catch {
        // Without storage, the token stays in the address instead.
        return;
      }

      void navigate({ hash: '', replace: true });
    }
  }, [fromLink, navigate]);

  if (reset.isSuccess) {
    return (
      <ResetPasswordLayout>
        <div className='space-y-4 text-sm'>
          <p role='status'>
            Your password is changed, and every device was signed out. Sign in
            with your new password.
          </p>
          <Button asChild className='w-full'>
            <Link to='/login'>Sign in</Link>
          </Button>
        </div>
      </ResetPasswordLayout>
    );
  }

  if (hydrated && (!token || reset.error instanceof ExpiredLinkError)) {
    return (
      <ResetPasswordLayout>
        <div className='space-y-4 text-sm'>
          <p role='alert'>
            This link has expired or was already used. Reset links work once,
            for an hour.
          </p>
          <Button asChild className='w-full'>
            <Link to='/forgot-password' onClick={forgetToken}>
              Get a new link
            </Link>
          </Button>
        </div>
      </ResetPasswordLayout>
    );
  }

  return (
    <ResetPasswordLayout>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <FieldSet disabled={!hydrated}>
          <FieldGroup>
            <form.Field name='password'>
              {(field) => (
                <Field data-invalid={field.state.meta.errors.length > 0}>
                  <FieldLabel htmlFor='reset-password'>New password</FieldLabel>
                  <Input
                    id='reset-password'
                    type='password'
                    minLength={12}
                    maxLength={128}
                    required
                    aria-describedby='reset-password-description'
                    autoComplete='new-password'
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldDescription id='reset-password-description'>
                    At least 12 characters.
                  </FieldDescription>
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>
            <form.Field name='confirm'>
              {(field) => (
                <Field data-invalid={field.state.meta.errors.length > 0}>
                  <FieldLabel htmlFor='reset-confirm'>
                    Confirm new password
                  </FieldLabel>
                  <Input
                    id='reset-confirm'
                    type='password'
                    required
                    autoComplete='new-password'
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>
            {reset.error && (
              <Alert variant='destructive'>
                <AlertDescription>{reset.error.message}</AlertDescription>
              </Alert>
            )}
            <Button type='submit' disabled={reset.isPending || !hydrated}>
              {reset.isPending ? 'Changing password…' : 'Change password'}
            </Button>
          </FieldGroup>
        </FieldSet>
      </form>
    </ResetPasswordLayout>
  );
}
