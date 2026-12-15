import { useQuery } from '@tanstack/react-query';
import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { Save, Shuffle } from 'lucide-react';
import { applicationQueryOptions } from '../../-utils/queries';
import type { ThemeDraft } from '../../-utils/studio-session';
import {
  ColorTokens,
  NumberTokens,
  type SavedTheme,
  SiteScheme,
  TextStyleTokens,
  useThemeForm,
} from '../-components/theme/editor';
import { ThemePreview } from '../-components/theme/preview';
import { themeQueryOptions, useProjectTheme } from '../-utils/theme';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export const Route = createFileRoute('/_studio/projects/$projectId/theme')({
  loader: ({ context, params }) =>
    context.queryClient
      .ensureQueryData(themeQueryOptions(params.projectId))
      .catch(() => undefined),
  component: Theme,
});

/** The project's theme, editable by its owners and read-only for others. */
function Theme() {
  const { projectId } = Route.useParams();
  const { workspaces } = projectRoute.useLoaderData();
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);
  // Owners edit the theme; people it is shared with see it.
  const canManage = workspaces.some(
    (workspace) => workspace.id === project?.workspaceId,
  );
  const { saved, draft } = useProjectTheme(projectId);

  if (saved.isPending) {
    return (
      <p className='flex items-center gap-2 p-6 text-sm text-muted-foreground'>
        <Spinner /> Loading the theme
      </p>
    );
  }

  if (saved.isError) {
    return (
      <div role='alert' className='space-y-2 p-6 text-sm'>
        <p>Unable to load the theme.</p>
        <Button
          size='sm'
          variant='outline'
          className='cursor-pointer'
          onClick={() => void saved.refetch()}
        >
          Retry
        </Button>
      </div>
    );
  }

  return (
    <ThemeForm
      // Another project's theme, or a newly saved revision, starts the form
      // again. Projects can share a revision number, so both make the key.
      key={`${projectId}/${saved.data.revision}`}
      projectId={projectId}
      saved={saved.data}
      draft={draft}
      canManage={canManage}
    />
  );
}

function ThemeForm({
  projectId,
  saved,
  draft,
  canManage,
}: {
  projectId: string;
  saved: SavedTheme;
  draft: ThemeDraft | undefined;
  canManage: boolean;
}) {
  const { form, discard, randomize, saving } = useThemeForm({
    projectId,
    saved,
    draft,
  });

  return (
    <form
      aria-label='Theme'
      className='flex h-full min-h-0 flex-col'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <div className='flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2'>
        <h1 className='mr-auto text-sm font-semibold'>Theme</h1>
        {canManage && (
          <>
            <Button
              type='button'
              variant='outline'
              size='sm'
              disabled={saving}
              className='cursor-pointer'
              onClick={randomize}
            >
              <Shuffle />
              Randomize
            </Button>
            <form.Subscribe
              selector={(state) =>
                JSON.stringify(state.values) !== JSON.stringify(saved.theme)
              }
            >
              {(changed) => (
                <>
                  <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    disabled={!changed || saving}
                    className='cursor-pointer'
                    onClick={discard}
                  >
                    Discard
                  </Button>
                  <Button
                    type='submit'
                    size='sm'
                    disabled={!changed || saving}
                    aria-label='Save theme'
                    className='cursor-pointer'
                  >
                    {saving ? <Spinner /> : <Save />}
                    Save
                  </Button>
                </>
              )}
            </form.Subscribe>
          </>
        )}
      </div>
      {/* Side by side, the tokens and the previews scroll on their own, so the previews stay in view. Stacked, they scroll together. */}
      <div className='grid min-h-0 flex-1 overflow-auto @3xl/pane:grid-cols-[minmax(0,1fr)_21rem] @3xl/pane:grid-rows-[minmax(0,1fr)] @3xl/pane:overflow-hidden'>
        <fieldset
          // Nothing changes while a save is on its way, so it keeps every edit.
          disabled={!canManage || saving}
          className='min-w-0 space-y-6 p-4 @3xl/pane:overflow-auto'
        >
          <SiteScheme form={form} />
          <ColorTokens form={form} />
          <NumberTokens form={form} kind='spacing' />
          <NumberTokens form={form} kind='radii' />
          <TextStyleTokens form={form} />
        </fieldset>
        <form.Subscribe selector={(state) => state.values}>
          {(theme) => (
            <aside
              aria-label='Theme preview'
              className='space-y-3 p-4 pt-0 @3xl/pane:overflow-auto @3xl/pane:pt-4 @3xl/pane:pl-0'
            >
              <ThemePreview theme={theme} scheme='light' />
              <ThemePreview theme={theme} scheme='dark' />
            </aside>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}
