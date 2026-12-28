import { useHotkey } from '@tanstack/react-hotkeys';
import {
  getRouteApi,
  Link,
  useLocation,
  useNavigate,
} from '@tanstack/react-router';
import {
  type BaseSizeClass,
  type SizeClass,
  sizeClass,
  sizeClassOrder,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import {
  ExternalLink,
  FilePlus,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeft,
  Settings2,
  Share2,
  Smartphone,
  Sun,
  Tablet,
} from 'lucide-react';
import {
  setProjectSidebar,
  useProjectSidebar,
} from '../../-hooks/project-sidebar';
import { SettingsLink } from '../../-settings/link';
import { hasOpenDialog, studioKeys } from '../../-utils/keybindings';
import { useOpenProject } from '../-hooks/project-access';
import { useProjectBar } from '../-hooks/project-bar';
import { sizeClassLabels } from '../-utils/size-preview';
import { defaultScheme, useProjectTheme } from '../-utils/theme';
import { PublishPopover } from './publish/publish-popover';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

const sizeClassIcons = {
  compact: Smartphone,
  medium: Tablet,
  expanded: Monitor,
} as const satisfies Record<SizeClass, unknown>;

/** Shows or hides the project's sidebar, also by its key. */
export function ProjectSidebarToggle() {
  const { projectId } = projectRoute.useParams();
  const visible = useProjectSidebar();

  function toggle() {
    if (!hasOpenDialog()) {
      setProjectSidebar(projectId, !visible);
    }
  }

  useHotkey(studioKeys.sidebar, toggle, {
    ignoreInputs: false,
    preventDefault: true,
  });

  return (
    <Button
      type='button'
      variant='ghost'
      size='icon-sm'
      aria-label='Toggle project sidebar'
      aria-pressed={visible}
      className='cursor-pointer'
      onClick={toggle}
    >
      <PanelLeft />
    </Button>
  );
}

/** Shows every canvas in the project in the other color scheme. */
function CanvasSchemeToggle() {
  const { projectId } = projectRoute.useParams();
  const { scheme: chosen } = projectRoute.useSearch();
  const { theme } = useProjectTheme(projectId);
  const scheme = chosen ?? defaultScheme(theme?.colorScheme);
  const next = scheme === 'dark' ? 'light' : 'dark';

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant='ghost' size='icon-sm' asChild>
          <Link
            to='.'
            search={(previous) => ({ ...previous, scheme: next })}
            aria-label={`Show ${next} colors`}
            className='cursor-pointer'
          >
            {scheme === 'dark' ? <Moon /> : <Sun />}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        Canvases show {scheme} colors. Click for {next}.
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Shows an app's canvases in another size class. The class the app is
 * designed in is marked, and choosing it clears the choice.
 */
function CanvasSizeSwitcher({ base }: { base: BaseSizeClass }) {
  const { size } = projectRoute.useSearch();
  const navigate = useNavigate();
  const shown = size ?? base;
  const ShownIcon = sizeClassIcons[shown];

  function choose(next: string) {
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        size: next === base ? undefined : sizeClass.parse(next),
      }),
    });
  }

  function label(item: SizeClass) {
    return `${sizeClassLabels[item]}${item === base ? ' (designed for)' : ''}`;
  }

  return (
    <>
      <SegmentedControl
        aria-label='Size class'
        value={shown}
        onValueChange={choose}
        className='hidden @3xl/studio-header:flex'
      >
        {sizeClassOrder(base).map((item) => {
          const Icon = sizeClassIcons[item];

          return (
            <Tooltip key={item}>
              <TooltipTrigger asChild>
                <SegmentedControlItem value={item} aria-label={label(item)}>
                  <Icon />
                </SegmentedControlItem>
              </TooltipTrigger>
              <TooltipContent>{label(item)}</TooltipContent>
            </Tooltip>
          );
        })}
      </SegmentedControl>
      {/* Smaller headers keep only the shown class's icon. */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            aria-label={`Size class: ${sizeClassLabels[shown]}`}
            className='cursor-pointer @3xl/studio-header:hidden'
          >
            <ShownIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          <DropdownMenuRadioGroup value={shown} onValueChange={choose}>
            {sizeClassOrder(base).map((item) => {
              const Icon = sizeClassIcons[item];

              return (
                <DropdownMenuRadioItem key={item} value={item}>
                  <Icon />
                  {label(item)}
                </DropdownMenuRadioItem>
              );
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

/** What can be done from the open screen, whether it has loaded or not. */
export function ProjectBarActions() {
  const project = useOpenProject();
  const { panel } = projectRoute.useSearch();
  const settingsOpen = useLocation({
    select: ({ search }) => search.settings !== undefined,
  });
  const {
    sizeBase,
    showsScheme,
    newPageApp,
    publishedApp,
    connectedSite,
    showsMenu,
  } = useProjectBar();

  if (!project) {
    return null;
  }

  return (
    <>
      {sizeBase && <CanvasSizeSwitcher base={sizeBase} />}
      {showsScheme && <CanvasSchemeToggle />}
      {newPageApp && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant='ghost' size='icon-sm' asChild>
              <Link
                to='.'
                search={(previous) => ({ ...previous, panel: 'new-page' })}
                aria-label='New page'
                className='cursor-pointer'
              >
                <FilePlus className='size-4' />
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>New page in {newPageApp.name}</TooltipContent>
        </Tooltip>
      )}
      {publishedApp && (
        <PublishPopover
          projectName={project.name}
          partId={publishedApp.id}
          open={!settingsOpen && panel === 'publish'}
        />
      )}
      {connectedSite && (
        <Button variant='ghost' size='icon-sm' asChild>
          <a
            href={connectedSite}
            target='_blank'
            rel='noreferrer'
            aria-label='Open connected site'
            title='Open connected site'
            className='cursor-pointer'
          >
            <ExternalLink className='size-4' />
          </a>
        </Button>
      )}
      {showsMenu && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              id='project-actions'
              variant='ghost'
              size='icon-sm'
              aria-label='Project actions'
              className='cursor-pointer'
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end'>
            <DropdownMenuItem asChild className='cursor-pointer'>
              <SettingsLink path={`applications/${project.id}`}>
                <Settings2 className='size-4' />
                Manage project
              </SettingsLink>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className='cursor-pointer'>
              <Link
                to='.'
                search={(previous) => ({ ...previous, panel: 'sharing' })}
              >
                <Share2 className='size-4' />
                Share project
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
}
