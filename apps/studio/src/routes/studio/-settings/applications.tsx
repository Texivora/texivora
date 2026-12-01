import { Link } from '@tanstack/react-router';
import { Box, ChevronRight } from 'lucide-react';
import { ApplicationForm } from '../-components/application-form';
import { SettingsFilter } from './filter';
import { ApplicationsSettingsLayout } from './layout';
import { useSettings } from './use-settings';

export function ApplicationSettings() {
  const {
    isDetail,
    application,
    selected,
    applications,
    workspaces,
    settingsQuery,
  } = useSettings();

  if (isDetail) {
    if (!application || !selected) {
      return (
        <ApplicationsSettingsLayout
          title='Application unavailable'
          description='You need workspace owner access to manage this application.'
        />
      );
    }

    return (
      <ApplicationsSettingsLayout
        title={application.name}
        description={`Manage application details in ${selected.name}.`}
      >
        <section className='space-y-4' aria-labelledby='application-general'>
          <h3 id='application-general' className='text-sm font-semibold'>
            General
          </h3>
          <ApplicationForm key={application.id} />
        </section>
      </ApplicationsSettingsLayout>
    );
  }

  const ownedIds = new Set(workspaces.data?.map((item) => item.id));
  const managed =
    applications.data?.filter((item) => ownedIds.has(item.workspaceId)) ?? [];
  const matches = managed.filter((item) =>
    item.name.toLowerCase().includes(settingsQuery.toLowerCase()),
  );

  return (
    <ApplicationsSettingsLayout>
      <p className='text-sm text-muted-foreground'>
        {managed.length} applications · Select an application to manage its
        details.
      </p>
      <SettingsFilter />
      <div className='overflow-hidden rounded-xl border bg-card/30'>
        {matches.map((item) => (
          <Link
            key={item.id}
            to='/studio/settings/applications/$applicationId'
            params={{ applicationId: item.id }}
            className='group flex items-center gap-4 border-b p-4 transition-colors last:border-b-0 hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none md:px-5'
          >
            <span className='flex size-10 shrink-0 items-center justify-center rounded-xl border bg-background text-primary'>
              <Box className='size-4' />
            </span>
            <span className='min-w-0 flex-1'>
              <span className='block truncate text-sm font-medium'>
                {item.name}
              </span>
              <span className='mt-1 block truncate text-xs text-muted-foreground'>
                {
                  workspaces.data?.find(
                    (workspace) => workspace.id === item.workspaceId,
                  )?.name
                }
              </span>
            </span>
            <ChevronRight
              aria-hidden='true'
              className='size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5'
            />
          </Link>
        ))}
        {matches.length === 0 && (
          <p className='p-8 text-center text-sm text-muted-foreground'>
            No applications found.
          </p>
        )}
      </div>
    </ApplicationsSettingsLayout>
  );
}
