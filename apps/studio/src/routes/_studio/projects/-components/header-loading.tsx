import { useQuery } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Skeleton } from '@texivora/ui/components/skeleton';
import {
  Braces,
  Download,
  Plus,
  Redo2,
  Save,
  Shuffle,
  Undo2,
  Upload,
} from 'lucide-react';
import type { ComponentProps, ComponentType } from 'react';
import type { HeaderSlot } from '../../-components/shell/header-context';
import { StudioHeaderSlot } from '../../-components/shell/header-slot';
import { appearanceQueryOptions } from '../../-utils/appearance';
import { useBackendPart } from '../-hooks/backend-part';
import { useProjectPermission } from '../-hooks/project-access';
import { useProjectScreen } from '../-hooks/project-bar';
import { DataEnvironmentMenu } from '../$projectId/data/-components/development-data';
import { PluginSearch } from '../$projectId/plugins/-components/search';
import { PluginViewOptions } from '../$projectId/plugins/-components/view-options';
import { AssetUploadButton } from './assets/library';
import { CanvasViews } from './editor/canvas-views';
import { ProjectPaneActions, ProjectPaneBar, ProjectPaneTitle } from './pane';
import { SiteTabs } from './publish/site-tabs';

/*
 * The project bar while its screen loads. What it always has is there from the
 * start: a control that acts on what is loading is disabled, and the others
 * work. Only what is not known yet, such as a page's name, is a skeleton.
 */

function DisabledButton(props: ComponentProps<typeof Button>) {
  return <Button type='button' size='sm' disabled {...props} />;
}

/** The page's name, or which data is shown. */
function HeadingLoading() {
  const screen = useProjectScreen();
  const canDesign = useProjectPermission('design');
  const backend = useBackendPart();

  if (screen === 'canvas' && canDesign) {
    return <Skeleton aria-hidden='true' className='h-8 w-54' />;
  }

  return screen === 'data' && backend ? <DataEnvironmentMenu disabled /> : null;
}

/** What the screen is called, for those that say so in the bar. */
function PageTitle() {
  switch (useProjectScreen()) {
    case 'app':
      return <SiteTabs />;
    case 'theme':
      return 'Theme';
    case 'assets':
      return 'Assets';
    case 'plugins':
      return <span className='sr-only'>Plugins</span>;
    default:
      return <Skeleton aria-hidden='true' className='h-4 w-40' />;
  }
}

function PluginsActions() {
  const canManage = useProjectPermission('manage');

  return (
    <>
      <PluginSearch disabled />
      <PluginViewOptions disabled />
      {canManage && (
        <DisabledButton variant='outline'>
          <Plus />
          Add icon pack
        </DisabledButton>
      )}
    </>
  );
}

function ThemeActions() {
  return (
    <>
      <DisabledButton variant='outline'>
        <Upload />
        Import
      </DisabledButton>
      <DisabledButton variant='outline'>
        <Download />
        Export
      </DisabledButton>
      <DisabledButton variant='outline'>
        <Shuffle />
        Randomize
      </DisabledButton>
      <DisabledButton variant='ghost'>Discard</DisabledButton>
      <DisabledButton aria-label='Save theme'>
        <Save />
        Save
      </DisabledButton>
    </>
  );
}

function PageActions() {
  const screen = useProjectScreen();
  const canDesign = useProjectPermission('design');

  if (screen === 'plugins') {
    return <PluginsActions />;
  }

  if (!canDesign) {
    return null;
  }

  switch (screen) {
    case 'theme':
      return <ThemeActions />;
    case 'assets':
      return (
        <AssetUploadButton disabled pending={false} onFiles={() => undefined} />
      );
    case 'drafts':
      return (
        <>
          <DisabledButton variant='outline'>Discard</DisabledButton>
          <DisabledButton>Add to project</DisabledButton>
        </>
      );
    default:
      return null;
  }
}

function PageLoading() {
  const screen = useProjectScreen();

  // The others have nothing here.
  if (
    !screen ||
    !['app', 'theme', 'assets', 'plugins', 'drafts'].includes(screen)
  ) {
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
  const canDesign = useProjectPermission('design');

  return screen === 'canvas' && canDesign;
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
