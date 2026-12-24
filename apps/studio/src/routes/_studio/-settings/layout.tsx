import { defineResourceLayout } from '@jfdevelops/react-layout';
import { Button } from '@texivora/ui/components/button';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { ChevronLeft } from 'lucide-react';
import { z } from 'zod';
import { SettingsBreadcrumbs } from './breadcrumbs';
import { SettingsContent } from './content';
import { SettingsFooter } from './footer';
import { SettingsFrame } from './frame';
import { SettingsHeader } from './header';
import { SettingsLink } from './link';
import { SettingsMobileBar } from './mobile-bar';
import { SettingsNavigation } from './navigation';
import { useSettings } from './use-settings';

const settingsLayout = defineResourceLayout.withLayout({
  resources: [
    'workspaces',
    'applications',
    'appearance',
    'keybindings',
    'agents',
  ],
  options: { title: z.string(), description: z.string() },
  shell: {
    render: function SettingsOverlay(_props, { children }) {
      const { isOpen, close } = useSettings();
      const isMobile = useIsMobile();

      return (
        <ResponsiveDialog
          open={isOpen}
          onOpenChange={(open) => {
            if (!open) {
              close();
            }
          }}
        >
          <ResponsiveDialogContent
            aria-describedby={undefined}
            data-slot='settings-dialog'
            className={{
              dialog:
                'h-[min(90dvh,56rem)] max-h-none w-[calc(100%-3rem)] max-w-[90rem] flex-row gap-0 overflow-hidden rounded-2xl p-0 shadow-2xl',
              drawer:
                'h-[calc(100dvh-1rem)] gap-0 overflow-clip data-[vaul-drawer-direction=bottom]:max-h-[calc(100dvh-1rem)]',
            }}
          >
            <ResponsiveDialogTitle className='sr-only'>
              Settings
            </ResponsiveDialogTitle>
            {isMobile ? <SettingsMobileBar /> : <SettingsNavigation />}
            {children}
          </ResponsiveDialogContent>
        </ResponsiveDialog>
      );
    },
  },
  layout: {
    props: {
      include: {
        title: { required: false, suppliedVia: 'component' },
        description: { required: false, suppliedVia: 'component' },
      },
    },
    composables: (create) => ({
      Frame: create({
        name: ({ capitalize, resource }) =>
          `${capitalize(resource)}SettingsFrame`,
        wrapWith: SettingsFrame,
      }),
      Header: create({
        name: ({ capitalize, resource }) =>
          `${capitalize(resource)}SettingsHeader`,
        wrapWith: SettingsHeader,
      }),
      Footer: create({
        name: ({ capitalize, resource }) =>
          `${capitalize(resource)}SettingsFooter`,
        wrapWith: SettingsFooter,
      }),
      Content: create({
        name: ({ capitalize, resource }) =>
          `${capitalize(resource)}SettingsContent`,
        wrapWith: SettingsContent,
      }),
    }),
    render: function SettingsPage(
      { title, description, children },
      { composables },
    ) {
      const {
        isDetail,
        isNew,
        workspaces,
        section,
        selected,
        application,
        parentWorkspaceId,
      } = useSettings();
      const isMobile = useIsMobile();
      const canEdit =
        (isNew && Boolean(workspaces.data?.length)) ||
        (isDetail &&
          Boolean(selected) &&
          (section === 'workspaces' || Boolean(application)));

      const hasDetail = isDetail && canEdit;

      return (
        <composables.Frame>
          {isMobile ? null : (
            <composables.Header>
              {parentWorkspaceId && (
                <Button
                  variant='ghost'
                  size='icon-sm'
                  className='mr-2 shrink-0 cursor-pointer'
                  asChild
                >
                  <SettingsLink
                    path={`workspaces/${parentWorkspaceId}`}
                    aria-label='Back to workspace settings'
                  >
                    <ChevronLeft />
                  </SettingsLink>
                </Button>
              )}
              <SettingsBreadcrumbs />
            </composables.Header>
          )}
          <composables.Content>
            <div className='mx-auto w-full max-w-5xl space-y-8 px-4 py-6 md:px-10 md:py-8'>
              {isMobile || hasDetail || section === 'appearance' ? null : (
                <div className='space-y-1.5'>
                  <h2 className='text-xl font-semibold tracking-tight'>
                    {title}
                  </h2>
                  <p className='text-sm leading-relaxed text-muted-foreground'>
                    {description}
                  </p>
                </div>
              )}
              {children}
            </div>
          </composables.Content>
          {!canEdit ? null : (
            <composables.Footer>
              <div
                id='settings-form-actions'
                className='max-md:flex-1 empty:hidden'
              />
            </composables.Footer>
          )}
        </composables.Frame>
      );
    },
  },
});

export const {
  Shell: SettingsShell,
  createResourceLayout: createSettingsLayout,
} = settingsLayout;
export const WorkspacesSettingsLayout = createSettingsLayout({
  resource: 'workspaces',
  title: 'Workspaces',
  description: 'Manage the spaces where your applications live.',
});
export const ApplicationsSettingsLayout = createSettingsLayout({
  resource: 'applications',
  title: 'Projects',
  description:
    'Manage your applications, their details and external connections.',
});

export const AppearanceSettingsLayout = createSettingsLayout({
  resource: 'appearance',
  title: 'Appearance',
  description: 'Personalize how Studio looks.',
});

export const AgentsSettingsLayout = createSettingsLayout({
  resource: 'agents',
  title: 'Agents',
  description: 'Let the agent you already use work in Texivora for you.',
});

export const KeybindingsSettingsLayout = createSettingsLayout({
  resource: 'keybindings',
  title: 'Keyboard shortcuts',
  description: 'Keyboard controls available in Studio.',
});
