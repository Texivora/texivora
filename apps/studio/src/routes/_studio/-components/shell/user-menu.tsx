import { useQueryClient } from '@tanstack/react-query';
import {
  Link,
  useHydrated,
  useNavigate,
  useRouteContext,
  useRouter,
} from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Avatar, AvatarFallback } from '@texivora/ui/components/avatar';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { ArrowLeft, LogOut, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { clearAccount } from '../../../../lib/account';
import { authClient } from '../../../../lib/auth-client';
import { websiteUrl } from '../../../../lib/website';
import { SettingsLink } from '../../-settings/link';

export function UserMenu() {
  const { user } = useRouteContext({ from: '/_studio' });
  const hydrated = useHydrated();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);

  async function signOut() {
    setError(false);
    setPending(true);

    try {
      const result = await authClient.signOut();

      if (result.error) {
        setError(true);

        return;
      }

      await navigate({ to: '/login' });
      router.clearCache();
      clearAccount(queryClient);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant='ghost'
          size='icon'
          className='size-10 rounded-full'
          aria-label='Account menu'
          disabled={!hydrated}
        >
          <Avatar className='size-9 ring-4 ring-accent'>
            <AvatarFallback className='bg-primary text-primary-foreground'>
              {user.name.slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side='right' align='end' className='w-64'>
        <DropdownMenuLabel>
          <p className='text-sm font-medium text-foreground'>{user.name}</p>
          <p className='truncate text-xs text-muted-foreground'>{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <SettingsLink path=''>
            <Settings2 />
            Settings
          </SettingsLink>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={websiteUrl}>
            <ArrowLeft />
            Back to website
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={pending}
          onSelect={(event) => {
            event.preventDefault();
            void signOut();
          }}
        >
          <LogOut />
          Sign out
        </DropdownMenuItem>
        {error ? (
          <Alert variant='destructive'>
            <AlertDescription>
              Unable to sign out. Please try again.
            </AlertDescription>
          </Alert>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
