import { useQuery } from '@tanstack/react-query';
import { useParams, useSearch } from '@tanstack/react-router';
import { draftActions } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Braces, Redo2, Save, Undo2 } from 'lucide-react';
import type { ComponentProps, ComponentType } from 'react';
import { ProjectPlugins } from '../../-components/plugins/studio-plugins';
import type { HeaderSlot } from '../../-components/shell/header-context';
import { StudioHeaderSlot } from '../../-components/shell/header-slot';
import { appearanceQueryOptions } from '../../-utils/appearance';
import { useAllowedIn, useProjectPermission } from '../-hooks/project-access';
import { useProjectScreen } from '../-hooks/project-bar';
import { PluginSearch } from '../$projectId/plugins/-components/search';
import { UploadIconsLink } from '../$projectId/plugins/-components/upload-link';
import { PluginViewOptions } from '../$projectId/plugins/-components/view-options';
import { DraftActionsLoading } from './drafts/actions-loading';
import { CanvasViews } from './editor/canvas-views';
import { ProjectPaneActions, ProjectPaneBar, ProjectPaneTitle } from './pane';
import { PluginScreenHeaderLoading, usePluginScreen } from './plugin-screen';
import { SiteTitle } from './publish/site-title';

/*
 * The project bar while its screen loads. What it always has is there from the
 * start: a control that acts on what is loading is disabled, and the others
 * work. Only what is not known yet, such as a page's name, is a skeleton.
 */

function DisabledButton(props: ComponentProps<typeof Button>) {
  return <Button type='button' size='sm' disabled {...props} />;
}

/** The page's name. */
function HeadingLoading() {
  const screen = useProjectScreen();
  const canEditPages = useProjectPermission('editor.editPages');

  return (
    screen === 'canvas' &&
    canEditPages && <Skeleton aria-hidden='true' className='h-8 w-54' />
  );
}

/** What the screen is called, for those that say so in the bar. */
function PageTitle() {
  switch (useProjectScreen()) {
    case 'app':
      return <SiteTitle />;
    case 'plugins':
      return <span className='sr-only'>Plugins</span>;
    default:
      return <Skeleton aria-hidden='true' className='h-4 w-40' />;
  }
}

function PluginsActions() {
  return (
    <>
      <PluginSearch disabled />
      <PluginViewOptions disabled />
      <UploadIconsLink />
    </>
  );
}

function PageActions() {
  const screen = useProjectScreen();
  const canOpenDrafts = useProjectPermission(draftActions);

  switch (screen) {
    case 'plugins':
      return <PluginsActions />;
    case 'drafts':
      return canOpenDrafts && <DraftActionsLoading />;
    default:
      return null;
  }
}

function PageLoading() {
  const screen = useProjectScreen();
  const shown = usePluginScreen(screen);
  const { projectId = '' } = useParams({ strict: false });
  const [allowed] = useAllowedIn(projectId, shown ? [shown] : []);

  if (shown) {
    return allowed ? (
      <ProjectPlugins projectId={projectId}>
        <PluginScreenHeaderLoading screen={allowed} />
      </ProjectPlugins>
    ) : null;
  }

  // The others have nothing here.
  if (!screen || !['app', 'plugins', 'drafts'].includes(screen)) {
    return null;
  }

  return (
    <ProjectPaneBar>
      <ProjectPaneTitle>
        <PageTitle />
      </ProjectPaneTitle>
      <ProjectPaneActions>
        <PageActions />
      </ProjectPaneActions>
    </ProjectPaneBar>
  );
}

/** Whether the bar has the controls of the editor. */
function useOpensEditor() {
  const screen = useProjectScreen();
  const canEditPages = useProjectPermission('editor.editPages');

  return screen === 'canvas' && canEditPages;
}

/** The canvas's views, placeholders and zoom. */
function ViewsLoading() {
  const opensEditor = useOpensEditor();
  const overview = useSearch({
    strict: false,
    select: ({ canvas }) => canvas === 'overview',
  });

  if (!opensEditor) {
    return null;
  }

  return (
    <div className='flex items-center gap-1'>
      <CanvasViews
        disabled
        splits={false}
        value={overview ? 'overview' : 'page'}
      />
      <DisabledButton
        variant='ghost'
        size='icon'
        aria-label='Placeholders'
        className='size-7 text-muted-foreground'
      >
        <Braces className='size-3.5' />
      </DisabledButton>
      <Select disabled value='fit'>
        <SelectTrigger
          aria-label='Canvas zoom'
          className='ml-auto hidden h-7 w-16 border-0 text-xs shadow-none @xl/studio-header:flex @3xl/studio-header:w-24'
        >
          <SelectValue>Fit</SelectValue>
        </SelectTrigger>
      </Select>
    </div>
  );
}

/** Undo, redo, and either Save or whether everything is saved. */
function SaveLoading() {
  const opensEditor = useOpensEditor();
  const appearance = useQuery(appearanceQueryOptions);
  const preview = useSearch({
    strict: false,
    select: ({ view }) => view === 'preview',
  });

  if (!opensEditor) {
    return null;
  }

  return (
    <>
      {!preview && (
        <div className='flex items-center'>
          <DisabledButton variant='ghost' size='icon-sm' aria-label='Undo'>
            <Undo2 />
          </DisabledButton>
          <DisabledButton variant='ghost' size='icon-sm' aria-label='Redo'>
            <Redo2 />
          </DisabledButton>
        </div>
      )}
      {appearance.data?.autosave ? (
        <Skeleton
          aria-hidden='true'
          className='h-4 w-3.5 @3xl/studio-header:w-20'
        />
      ) : (
        <DisabledButton size='icon-sm' aria-label='Save page'>
          <Save />
        </DisabledButton>
      )}
    </>
  );
}

/** The parts of the project bar that a screen fills, while it loads. */
export const headerLoading = {
  heading: HeadingLoading,
  page: PageLoading,
  views: ViewsLoading,
  save: SaveLoading,
} as const satisfies Partial<Record<HeaderSlot, ComponentType>>;

/** Fills the project bar for a screen that is loading. */
export function ScreenHeaderLoading() {
  return (
    <>
      <StudioHeaderSlot name='heading'>
        <HeadingLoading />
      </StudioHeaderSlot>
      <StudioHeaderSlot name='page'>
        <PageLoading />
      </StudioHeaderSlot>
      <StudioHeaderSlot name='views'>
        <ViewsLoading />
      </StudioHeaderSlot>
      <StudioHeaderSlot name='save'>
        <SaveLoading />
      </StudioHeaderSlot>
    </>
  );
}
