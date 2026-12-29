import { cn } from '@texivora/ui/lib/utils';
import {
  Bot,
  Boxes,
  ChevronRight,
  Keyboard,
  Layers,
  Palette,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import { StudioPlaceholder } from '../-components/plugins/studio-placeholder';
import { SettingsLink } from './link';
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

function SettingsNavigationLink({
  className,
  ...props
}: ComponentProps<typeof SettingsLink>) {
  return (
    <SettingsLink
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-[current=page]:bg-accent aria-[current=page]:text-foreground',
        className,
      )}
      {...props}
    />
  );
}

function SettingsHubLink({
  className,
  ...props
}: ComponentProps<typeof SettingsLink>) {
  return (
    <SettingsLink
      className={cn(
        'flex items-center gap-3 px-4 py-3.5 text-sm font-medium hover:bg-accent focus-visible:bg-accent focus-visible:outline-none',
        className,
      )}
      {...props}
    />
  );
}

export function SettingsNavigation() {
  const { section } = useSettings();

  return (
    <aside className='flex w-60 shrink-0 flex-col border-r bg-muted/35'>
      <div className='flex h-16 shrink-0 items-center border-b px-4'>
        <SettingsIdentity />
      </div>
      <nav
        aria-label='Settings sections'
        className='flex min-h-0 flex-col gap-1 overflow-y-auto px-3 py-4'
      >
        <SettingsNavigationLink
          path='keybindings'
          aria-current={section === 'keybindings' ? 'page' : undefined}
        >
          <Keyboard className='size-4' />
          Keyboard shortcuts
        </SettingsNavigationLink>
        <SettingsNavigationLink
          path='appearance'
          aria-current={section === 'appearance' ? 'page' : undefined}
        >
          <Palette className='size-4' />
          Appearance
        </SettingsNavigationLink>
        <SettingsNavigationLink
          path='agents'
          aria-current={section === 'agents' ? 'page' : undefined}
        >
          <Bot className='size-4' />
          Agents
        </SettingsNavigationLink>
        <SettingsNavigationLink
          path='workspaces'
          aria-current={section === 'workspaces' ? 'page' : undefined}
        >
          <Layers className='size-4' />
          Workspaces
        </SettingsNavigationLink>
        <SettingsNavigationLink
          path='applications'
          aria-current={section === 'applications' ? 'page' : undefined}
        >
          <Boxes className='size-4' />
          Projects
        </SettingsNavigationLink>
      </nav>
      <div className='mt-auto shrink-0 space-y-4 px-6 py-5 empty:hidden'>
        <StudioPlaceholder name='settingsEnd' />
      </div>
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
        <SettingsHubLink path='keybindings'>
          <Keyboard className='size-4 text-muted-foreground' />
          <span className='flex-1'>Keyboard shortcuts</span>
          <ChevronRight
            aria-hidden='true'
            className='size-4 text-muted-foreground'
          />
        </SettingsHubLink>
        <SettingsHubLink path='appearance'>
          <Palette className='size-4 text-muted-foreground' />
          <span className='flex-1'>Appearance</span>
          <ChevronRight
            aria-hidden='true'
            className='size-4 text-muted-foreground'
          />
        </SettingsHubLink>
        <SettingsHubLink path='agents'>
          <Bot className='size-4 text-muted-foreground' />
          <span className='flex-1'>Agents</span>
          <ChevronRight
            aria-hidden='true'
            className='size-4 text-muted-foreground'
          />
        </SettingsHubLink>
        <SettingsHubLink path='workspaces'>
          <Layers className='size-4 text-muted-foreground' />
          <span className='flex-1'>Workspaces</span>
          <ChevronRight
            aria-hidden='true'
            className='size-4 text-muted-foreground'
          />
        </SettingsHubLink>
        <SettingsHubLink path='applications'>
          <Boxes className='size-4 text-muted-foreground' />
          <span className='flex-1'>Projects</span>
          <ChevronRight
            aria-hidden='true'
            className='size-4 text-muted-foreground'
          />
        </SettingsHubLink>
      </nav>
      <div className='mt-auto space-y-4 px-1 empty:hidden'>
        <StudioPlaceholder name='settingsEnd' />
      </div>
    </div>
  );
}
