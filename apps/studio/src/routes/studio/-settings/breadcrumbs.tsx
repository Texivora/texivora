import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useSettings } from './use-settings';

export function SettingsBreadcrumbs() {
  const { section, isDetail, selected, application } = useSettings();
  const label = section === 'workspaces' ? 'Workspaces' : 'Applications';
  const destination =
    section === 'workspaces'
      ? '/studio/settings/workspaces'
      : '/studio/settings/applications';
  const name = section === 'workspaces' ? selected?.name : application?.name;
  let detail = null;

  if (isDetail) {
    detail = (
      <>
        <li aria-hidden='true'>
          <ChevronRight className='size-3.5 text-muted-foreground' />
        </li>
        <li
          className='truncate font-medium text-foreground'
          aria-current='page'
        >
          {name ?? 'Unavailable'}
        </li>
      </>
    );
  }

  return (
    <nav aria-label='Settings breadcrumb' className='min-w-0'>
      <ol className='flex min-w-0 items-center gap-2 text-sm text-muted-foreground'>
        <li className='hidden sm:block'>
          <Link
            to='/studio/settings/workspaces'
            className='transition-colors hover:text-foreground'
          >
            Settings
          </Link>
        </li>
        <li aria-hidden='true' className='hidden sm:block'>
          <ChevronRight className='size-3.5' />
        </li>
        <li>
          <Link
            to={destination}
            aria-current={isDetail ? undefined : 'page'}
            className='transition-colors hover:text-foreground'
          >
            {label}
          </Link>
        </li>
        {detail}
      </ol>
    </nav>
  );
}
