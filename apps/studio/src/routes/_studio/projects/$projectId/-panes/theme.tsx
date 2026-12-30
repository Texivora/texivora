import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { Save, Shuffle } from 'lucide-react';
import { ThemeProposalNotices } from '../../../-components/agent-drafts/theme-notice';
import {
  ColorTokens,
  NumberTokens,
  SiteScheme,
  TextStyleTokens,
  ThemeFormProvider,
  useThemeFormContext,
} from '../../-components/theme/editor';
import { ThemeExportButton } from '../../-components/theme/export-button';
import { ThemeImportButton } from '../../-components/theme/import/button';
import {
  ThemeLayout,
  ThemePreviews,
  ThemeSections,
  ThemeTokens,
} from '../../-components/theme/layout';
import { PluginSections } from '../../-components/theme/plugin-sections';
import { ThemePreview } from '../../-components/theme/preview';
import { ThemeReview } from '../../-components/theme/review/dialog';
import { ThemeSkeleton } from '../../-components/theme/skeleton';
import { useProjectPermission } from '../../-hooks/project-access';
import { themeQueryOptions } from '../../-utils/theme';
import {
  defineResourceLayout,
  errorState,
  loadingStateOf,
  paneState,
} from '../-layout';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const themeFormId = 'project-theme';

/** What changes the whole theme, and Save, which submits the form. */
function ThemeActions() {
  const { form, discard, randomize, saved, saving } = useThemeFormContext();

  return (
    <>
      <ThemeImportButton />
      <ThemeReview />
      <ThemeExportButton />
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
              form={themeFormId}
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
  );
}

/** The tokens beside light and dark previews of them. */
function ThemeFields() {
  const { projectId } = projectRoute.useParams();
  const { form, saving } = useThemeFormContext();
  const canEdit = useProjectPermission('theme.edit');

  return (
    <ThemeLayout
      id={themeFormId}
      aria-label='Theme'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <ThemeSections>
        <ThemeTokens
          // Nothing changes while a save is on its way, so it keeps every edit.
          disabled={!canEdit || saving}
        >
          {canEdit && <ThemeProposalNotices projectId={projectId} />}
          <SiteScheme form={form} />
          <ColorTokens form={form} />
          <NumberTokens form={form} kind='spacing' />
          <NumberTokens form={form} kind='radii' />
          <TextStyleTokens form={form} />
        </ThemeTokens>
        {/* A plugin asks itself what someone can do there. */}
        <PluginSections projectId={projectId} />
      </ThemeSections>
      <form.Subscribe selector={(state) => state.values}>
        {(theme) => (
          <ThemePreviews aria-label='Theme preview'>
            <ThemePreview theme={theme} scheme='light' />
            <ThemePreview theme={theme} scheme='dark' />
          </ThemePreviews>
        )}
      </form.Subscribe>
    </ThemeLayout>
  );
}

/** The project's theme, editable by its owners and read-only for others. */
const themeState = paneState.createRenderState({
  state: 'default',
  render: function ThemePage(props, { composables }) {
    const { projectId } = projectRoute.useParams();
    const { data: saved } = useSuspenseQuery(themeQueryOptions(projectId));
    const canEdit = useProjectPermission('theme.edit');

    return (
      // Another project's theme, or a newly saved revision, starts the form
      // again. Projects can share a revision number, so both make the key.
      <ThemeFormProvider key={`${projectId}/${saved.revision}`}>
        <composables.Ref {...props} actions={canEdit && <ThemeActions />}>
          <ThemeFields />
        </composables.Ref>
      </ThemeFormProvider>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...themeState,
    ...loadingStateOf(ThemeSkeleton),
    ...errorState,
  },
});

export const ThemePane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'theme',
  name: 'ThemePane',
  title: 'Theme',
  subject: 'the theme',
});
