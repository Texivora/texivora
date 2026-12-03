import { Link } from '@tanstack/react-router';
import { cn } from '@texivora/ui/lib/utils';
import { Boxes, ChevronRight, Layers, Palette } from 'lucide-react';
import { useSettings } from './use-settings';

function SettingsIdentity() {
  const { user } = useSettings();

  return (
    <div className='flex min-w-0 items-center gap-3 px-1'>
      <span className='flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary'>
        {user.name.slice(0, 1).toUpperCase()}
      </span>
      <div className='min-w-0'>
        <p className='truncate text-sm font-semibold'>{user.name}</p>
        <p className='truncate text-xs text-muted-foreground'>{user.email}</p>
      </div>
    </div>
  );
}

const links = [
  {
    section: 'appearance',
    to: '/settings/appearance',
    label: 'Appearance',
    icon: Palette,
  },
  {
    section: 'workspaces',
    to: '/settings/workspaces',
    label: 'Workspaces',
    icon: Layers,
  },
  {
    section: 'applications',
    to: '/settings/applications',
    label: 'Applications',
    icon: Boxes,
  },
] as const;

export function SettingsNavigation() {
  const { section } = useSettings();

  return (
    <aside className='flex w-60 shrink-0 flex-col border-r bg-muted/35'>
      <div className='flex h-16 shrink-0 items-center border-b px-4'>
        <SettingsIdentity />
      </div>
      <nav
        aria-label='Settings sections'
        className='flex flex-col gap-1 px-3 py-4'
      >
        {links.map((link) => (
          <Link
            key={link.section}
            to={link.to}
            aria-current={section === link.section ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              { 'bg-accent text-foreground': section === link.section },
            )}
          >
            <link.icon className='size-4' />
            {link.label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}

export function SettingsHub() {
  return (
    <div className='flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4'>
      <SettingsIdentity />
      <nav
        aria-label='Settings sections'
        className='divide-y overflow-hidden rounded-xl border'
      >
        {links.map((link) => (
          <Link
            key={link.section}
            to={link.to}
            className='flex items-center gap-3 px-4 py-3.5 text-sm font-medium hover:bg-accent focus-visible:bg-accent focus-visible:outline-none'
          >
            <link.icon className='size-4 text-muted-foreground' />
            <span className='flex-1'>{link.label}</span>
            <ChevronRight
              aria-hidden='true'
              className='size-4 text-muted-foreground'
            />
          </Link>
        ))}
      </nav>
    </div>
  );
}
