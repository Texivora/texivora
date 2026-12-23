import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { Save, Shuffle } from 'lucide-react';
import {
  ColorTokens,
  NumberTokens,
  SiteScheme,
  TextStyleTokens,
  ThemeFormProvider,
  useThemeFormContext,
} from '../../-components/theme/editor';
import { ThemeExportButton } from '../../-components/theme/export-button';
import { ThemeImportButton } from '../../-components/theme/import-button';
import { ThemePreview } from '../../-components/theme/preview';
import { useProjectPermission } from '../../-hooks/project-access';
import { themeQueryOptions } from '../../-utils/theme';
import {
  defineResourceLayout,
  errorState,
  loadingState,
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
  const { form, saving } = useThemeFormContext();
  const canDesign = useProjectPermission('design');

  return (
    <form
      id={themeFormId}
      aria-label='Theme'
      // Side by side, the tokens and the previews scroll on their own, so the previews stay in view. Stacked, they scroll together.
      className='grid min-h-0 flex-1 overflow-auto @3xl/pane:grid-cols-[minmax(0,1fr)_21rem] @3xl/pane:grid-rows-[minmax(0,1fr)] @3xl/pane:overflow-hidden'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <fieldset
        // Nothing changes while a save is on its way, so it keeps every edit.
        disabled={!canDesign || saving}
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
    </form>
  );
}

/** The project's theme, editable by its owners and read-only for others. */
const themeState = paneState.createRenderState({
  state: 'default',
  render: function ThemePage(props, { composables }) {
    const { projectId } = projectRoute.useParams();
    const { data: saved } = useSuspenseQuery(themeQueryOptions(projectId));
    const canDesign = useProjectPermission('design');

    return (
      // Another project's theme, or a newly saved revision, starts the form
      // again. Projects can share a revision number, so both make the key.
      <ThemeFormProvider key={`${projectId}/${saved.revision}`}>
        <composables.Ref {...props} actions={canDesign && <ThemeActions />}>
          <ThemeFields />
        </composables.Ref>
      </ThemeFormProvider>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...themeState,
    ...loadingState,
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
