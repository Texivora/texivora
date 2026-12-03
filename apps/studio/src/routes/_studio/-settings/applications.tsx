import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { ChevronRight, Plus } from 'lucide-react';
import { ApplicationForm } from '../-components/application-form';
import { ApplicationIcon } from '../-components/application-icon';
import { WorkspaceAvatar } from '../-components/workspace-avatar';
import { ApplicationIconPicker } from '../applications/-components/icon-picker';
import { SettingsFilter } from './filter';
import { ApplicationsSettingsLayout } from './layout';
import { settingsApplicationQueryOptions } from './queries';
import { useSettings } from './use-settings';
import { SettingsWorkspaceFilter } from './workspace-filter';

export function ApplicationSettings() {
  const {
    workspaceFilter,
    isDetail,
    application,
    selected,
    applications,
    workspaces,
    settingsQuery,
  } = useSettings();

  const results = useQuery({
    ...settingsApplicationQueryOptions(settingsQuery, workspaceFilter),
    enabled: !isDetail,
    placeholderData: keepPreviousData,
  });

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
        <section className='space-y-4' aria-labelledby='application-icon-title'>
          <h3 id='application-icon-title' className='text-sm font-semibold'>
            Icon
          </h3>
          <ApplicationIconPicker
            key={application.id}
            application={application}
          />
        </section>
      </ApplicationsSettingsLayout>
    );
  }

  const ownedIds = new Set(workspaces.data?.map((item) => item.id));
  const managed =
    applications.data?.filter((item) => ownedIds.has(item.workspaceId)) ?? [];
  const matches = results.data ?? [];

  return (
    <ApplicationsSettingsLayout>
      <p className='text-sm text-muted-foreground max-md:hidden'>
        {managed.length} applications · Select an application to manage its
        details.
      </p>
      <div className='flex flex-wrap items-center gap-3'>
        <SettingsFilter />
        <SettingsWorkspaceFilter />
        <Button asChild className='h-10 px-3 py-2'>
          <Link to='/settings/applications/new'>
            <Plus />
            New application
          </Link>
        </Button>
      </div>
      {results.isFetching && (
        <p role='status' className='text-sm text-muted-foreground'>
          Updating applications…
        </p>
      )}
      {results.isError && (
        <p role='alert'>Unable to filter applications. Please try again.</p>
      )}
      <div className='overflow-hidden rounded-xl border bg-card/30'>
        {matches.map((item) => (
          <Link
            key={item.id}
            to='/settings/applications/$applicationId'
            params={{ applicationId: item.id }}
            className='group flex items-center gap-4 border-b p-4 transition-colors last:border-b-0 hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none md:px-5'
          >
            <ApplicationIcon
              name={item.name}
              url={item.icon.url}
              monogramColor={item.icon.monogramColor}
              className='size-10 rounded-xl'
            />
            <span className='min-w-0 flex-1'>
              <span className='block truncate text-sm font-medium'>
                {item.name}
              </span>
              <span className='mt-1 flex items-center gap-1.5 text-xs text-muted-foreground'>
                <WorkspaceAvatar
                  name={
                    workspaces.data?.find(
                      (workspace) => workspace.id === item.workspaceId,
                    )?.name ?? 'Workspace'
                  }
                  imageUrl={
                    workspaces.data?.find(
                      (workspace) => workspace.id === item.workspaceId,
                    )?.imageUrl
                  }
                  className='size-4 shrink-0 rounded-sm'
                />
                <span className='truncate'>
                  {
                    workspaces.data?.find(
                      (workspace) => workspace.id === item.workspaceId,
                    )?.name
                  }
                </span>
              </span>
            </span>
            <ChevronRight
              aria-hidden='true'
              className='size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5'
            />
          </Link>
        ))}
        {!results.isPending && !results.isError && matches.length === 0 && (
          <p className='p-8 text-center text-sm text-muted-foreground'>
            No applications found.
          </p>
        )}
      </div>
    </ApplicationsSettingsLayout>
  );
}
