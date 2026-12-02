import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';
import { useEffect, useState } from 'react';
import { acceptInvitation, getSession } from '../server/functions';

export const Route = createFileRoute('/invitations')({
  loader: () => getSession(),
  component: InvitationPage,
});

function InvitationPage() {
  const user = Route.useLoaderData();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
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
      const invitation = await acceptInvitation({ data: { token } });
      await queryClient.invalidateQueries({ queryKey: ['applications'] });
      await navigate({
        to: '/applications/$applicationId',
        params: { applicationId: invitation.applicationId },
      });
    } catch {
      setError(
        'This invitation is expired, revoked, already used, or belongs to a different email address.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className='flex min-h-svh items-center justify-center p-6'>
      <Card className='w-full max-w-lg'>
        <CardHeader>
          <CardTitle>
            <h1 className='text-2xl'>You’re invited.</h1>
          </CardTitle>
          <CardDescription>
            Accept an invitation to view a shared application. Your access is
            limited to that application.
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-5'>
          {user ? (
            <>
              <p className='text-sm text-muted-foreground'>
                Signed in as {user.email}
              </p>
              <Button disabled={busy || !token} onClick={() => void accept()}>
                {busy ? 'Accepting…' : 'Accept invitation'}
              </Button>
            </>
          ) : (
            <>
              <p className='text-sm text-muted-foreground'>
                Create an account or sign in with the invited email address.
              </p>
              <div className='flex flex-wrap gap-3'>
                <Button asChild>
                  <Link to='/signup' hash={token}>
                    Create account
                  </Link>
                </Button>
                <Button variant='outline' asChild>
                  <Link to='/login' hash={token}>
                    Sign in
                  </Link>
                </Button>
              </div>
            </>
          )}
          {error ? (
            <Alert variant='destructive'>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <Button variant='link' asChild>
            <Link to='/'>Return to Studio</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
