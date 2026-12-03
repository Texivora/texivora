import { useQueryClient } from '@tanstack/react-query';
import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Brand } from '@texivora/ui/components/brand';
import { Button } from '@texivora/ui/components/button';
import {
  SiteHeader,
  SiteHeaderNavigation,
} from '@texivora/ui/components/site-header';
import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { clearAccount } from '../../lib/account';
import { authClient } from '../../lib/auth-client';
import { websiteUrl } from '../../lib/website';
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

      clearAccount(queryClient);
      await router.invalidate();
    } catch {
      setError('Unable to sign out. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className='flex min-h-svh flex-col bg-background text-foreground'>
      <SiteHeader>
        <a href={websiteUrl} aria-label='Texivora home'>
          <Brand />
        </a>
        <SiteHeaderNavigation>
          {invitation.userEmail ? null : (
            <Button variant='ghost' asChild>
              <Link to='/login' search={{ invitation: token }}>
                Sign in
              </Link>
            </Button>
          )}
          <Button asChild>
            <Link to='/'>
              Open Studio <ArrowRight />
            </Link>
          </Button>
        </SiteHeaderNavigation>
      </SiteHeader>
      <main className='mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-16'>
        <div className='max-w-xl space-y-6'>
          <h1 className='text-5xl font-semibold tracking-tight sm:text-6xl'>
            {invitation.isOpen
              ? 'You’re invited.'
              : 'This invitation is closed.'}
          </h1>
          <p
            role={invitation.isOpen ? undefined : 'alert'}
            className='text-lg leading-relaxed text-muted-foreground'
          >
            {invitation.isOpen
              ? 'Accept an invitation to view a shared application. Your access is limited to that application.'
              : 'It expired, was revoked or was already used. Ask the person who invited you for a new one.'}
          </p>
          {!invitation.isOpen ? null : !invitation.userEmail ? (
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
        </div>
      </main>
    </div>
  );
}
