import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { useEffect, useState } from 'react';

import { acceptInvitation, getSession } from '../server/functions';

import { Button } from '@management-platform/ui/components/button';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@management-platform/ui/components/card';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

export const Route = createFileRoute('/invitations')({ loader: () => getSession(), component: InvitationPage });

function InvitationPage() {
  const user = Route.useLoaderData();
  const navigate = useNavigate();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setToken(window.location.hash.slice(1));
  }, []);

  async function accept() {
    setBusy(true);
    setError('');

    try {
      await acceptInvitation({ data: { token } });
      await navigate({ to: '/studio' });
    } catch {
      setError('This invitation is expired, revoked, already used, or belongs to a different email address.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl">You’re invited.</h1>
          </CardTitle>
          <CardDescription>Accept an invitation to view a shared application. Your access is limited to that application.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {user ? (
            <>
              <p className="text-sm text-muted-foreground">Signed in as {user.email}</p>
              <Button disabled={busy || !token} onClick={() => void accept()}>
                {busy ? 'Accepting…' : 'Accept invitation'}
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Sign in or create an account with the invited email address in a new tab, then reopen your invitation link.
              </p>
              <Button asChild>
                <a href="/login" target="_blank" rel="noreferrer">
                  Sign in or create account
                </a>
              </Button>
            </>
          )}
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <Button variant="link" asChild>
            <Link to="/studio">Return to Studio</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
