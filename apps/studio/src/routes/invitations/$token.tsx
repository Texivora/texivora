import { useQueryClient } from '@tanstack/react-query';
import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from '@tanstack/react-router';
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
import { authClient } from '../../lib/auth-client';
import { acceptInvitation, getInvitation } from '../../server/functions';

export const Route = createFileRoute('/invitations/$token')({
  loader: ({ params }) => getInvitation({ data: { token: params.token } }),
  gcTime: 0,
  component: InvitationPage,
});

function InvitationPage() {
  const invitation = Route.useLoaderData();
  const { token } = Route.useParams();
  const router = useRouter();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  useEffect(() => setIsHydrated(true), []);

  async function accept() {
    setBusy(true);
    setError('');

    try {
      const accepted = await acceptInvitation({ data: { token } });
      await queryClient.invalidateQueries({ queryKey: ['applications'] });
      await navigate({
        to: '/applications/$applicationId',
        params: { applicationId: accepted.applicationId },
      });
    } catch {
      setError(
        'Unable to accept this invitation. Reload the page and try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError('');

    try {
      const result = await authClient.signOut();

      if (result.error) {
        setError('Unable to sign out. Please try again.');

        return;
      }

      queryClient.clear();
      await router.invalidate();
    } catch {
      setError('Unable to sign out. Please try again.');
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
          {!invitation.isOpen ? (
            <Alert variant='destructive'>
              <AlertDescription>
                This invitation has expired, was revoked or was already used.
                Ask the person who invited you for a new one.
              </AlertDescription>
            </Alert>
          ) : !invitation.userEmail ? (
            <>
              <p className='text-sm text-muted-foreground'>
                Create an account or sign in with the invited email address.
              </p>
              <div className='flex flex-wrap gap-3'>
                <Button asChild>
                  <Link to='/signup' search={{ invitation: token }}>
                    Create account
                  </Link>
                </Button>
                <Button variant='outline' asChild>
                  <Link to='/login' search={{ invitation: token }}>
                    Sign in
                  </Link>
                </Button>
              </div>
            </>
          ) : invitation.isRecipient ? (
            <>
              <p className='text-sm text-muted-foreground'>
                Signed in as {invitation.userEmail}
              </p>
              <Button
                disabled={busy || !isHydrated}
                onClick={() => void accept()}
              >
                {busy ? 'Accepting…' : 'Accept invitation'}
              </Button>
            </>
          ) : (
            <>
              <p className='text-sm text-muted-foreground'>
                You’re signed in as {invitation.userEmail}, but this invitation
                was sent to a different email address.
              </p>
              <Button
                disabled={busy || !isHydrated}
                onClick={() => void signOut()}
              >
                Sign out
              </Button>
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
