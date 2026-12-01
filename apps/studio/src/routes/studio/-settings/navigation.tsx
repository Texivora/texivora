import { Link } from '@tanstack/react-router';
import { cn } from '@texivora/ui/lib/utils';
import { Boxes, Layers, SlidersHorizontal } from 'lucide-react';
import { useSettings } from './use-settings';

export function SettingsNavigation() {
  const { section, user, workspaces, applications } = useSettings();
  const ownedIds = new Set(workspaces.data?.map((item) => item.id));
  const applicationCount =
    applications.data?.filter((item) => ownedIds.has(item.workspaceId))
      .length ?? 0;
  const linkClass =
    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <aside className='flex shrink-0 flex-col border-b bg-muted/35 md:w-60 md:border-r md:border-b-0'>
      <div className='flex h-16 shrink-0 items-center gap-2.5 px-5 text-sm font-semibold'>
        <SlidersHorizontal className='size-4 text-muted-foreground' />
        Settings
      </div>
      <nav
        aria-label='Settings sections'
        className='flex gap-1 px-3 pb-3 md:flex-col md:pt-5'
      >
        <p className='mb-2 hidden px-3 text-[11px] font-medium tracking-widest text-muted-foreground uppercase md:block'>
          Manage
        </p>
        <Link
          to='/studio/settings/workspaces'
          aria-current={section === 'workspaces' ? 'page' : undefined}
          className={cn(
            linkClass,
            section === 'workspaces' && 'bg-accent text-foreground',
          )}
        >
          <Layers className='size-4' />
          <span className='flex-1'>Workspaces</span>
          <span className='text-xs tabular-nums text-muted-foreground'>
            {workspaces.data?.length ?? 0}
          </span>
        </Link>
        <Link
          to='/studio/settings/applications'
          aria-current={section === 'applications' ? 'page' : undefined}
          className={cn(
            linkClass,
            section === 'applications' && 'bg-accent text-foreground',
          )}
        >
          <Boxes className='size-4' />
          <span className='flex-1'>Applications</span>
          <span className='text-xs tabular-nums text-muted-foreground'>
            {applicationCount}
          </span>
        </Link>
      </nav>
      <div className='mt-auto hidden h-20 shrink-0 items-center gap-3 border-t px-5 py-4 md:flex'>
        <span className='flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary'>
          {user.name.slice(0, 1).toUpperCase()}
        </span>
        <div className='min-w-0'>
          <p className='truncate text-sm font-medium'>{user.name}</p>
          <p className='truncate text-xs text-muted-foreground'>{user.email}</p>
        </div>
      </div>
    </aside>
  );
}
