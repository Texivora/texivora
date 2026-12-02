import { defineResourceLayout } from '@jfdevelops/react-layout';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import { z } from 'zod';
import { SettingsBreadcrumbs } from './breadcrumbs';
import { SettingsContent } from './content';
import { SettingsFooter } from './footer';
import { SettingsFrame } from './frame';
import { SettingsHeader } from './header';
import { SettingsNavigation } from './navigation';
import { useSettings } from './use-settings';

const settingsLayout = defineResourceLayout.withLayout({
  resources: ['workspaces', 'applications'],
  options: { title: z.string(), description: z.string() },
  shell: {
    render: function SettingsOverlay(_props, { children }) {
      const { isOpen, close } = useSettings();

      return (
        <Dialog
          open={isOpen}
          onOpenChange={(open) => {
            if (!open) {
              close();
            }
          }}
        >
          <DialogContent
            aria-describedby={undefined}
            data-slot='settings-dialog'
            className='flex h-[calc(100dvh-1rem)] max-h-none w-[calc(100%-1rem)] max-w-[90rem] flex-col gap-0 overflow-hidden rounded-2xl p-0 shadow-2xl sm:h-[min(90dvh,56rem)] sm:w-[calc(100%-3rem)] md:flex-row'
          >
            <DialogTitle className='sr-only'>Settings</DialogTitle>
            <SettingsNavigation />
            {children}
          </DialogContent>
        </Dialog>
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
        close,
      } = useSettings();
      const canEdit =
        (isNew && Boolean(workspaces.data?.length)) ||
        (isDetail &&
          Boolean(selected) &&
          (section === 'workspaces' || Boolean(application)));

      return (
        <composables.Frame>
          <composables.Header>
            <SettingsBreadcrumbs />
          </composables.Header>
          <composables.Content>
            <div className='w-full space-y-8 px-5 py-7 md:px-8 md:py-10'>
              <div className='space-y-1.5'>
                <h2 className='text-xl font-semibold tracking-tight'>
                  {title}
                </h2>
                <p className='text-sm leading-relaxed text-muted-foreground'>
                  {description}
                </p>
              </div>
              {children}
            </div>
          </composables.Content>
          <composables.Footer>
            {!canEdit && (
              <Button variant='outline' onClick={close}>
                Done
              </Button>
            )}
            <div id='settings-form-actions' />
          </composables.Footer>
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
  title: 'Applications',
  description:
    'Manage your applications, their details and external connections.',
});
