import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { projectType, supportsPages } from '@texivora/kernel';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import {
  ArrowRight,
  Check,
  Database,
  FileText,
  Pause,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { z } from 'zod';
import {
  changeProjectType,
  type listProjects,
} from '../../../../server/functions';
import { useSettingsNavigate } from '../../-settings/mask';
import { projectTypes } from '../../-utils/project-types';
import { releasesQueryOptions } from '../-utils/releases';

export function ProjectTypeChange({
  project,
  target,
  focusTarget = 'project-type',
}: {
  project: Awaited<ReturnType<typeof listProjects>>[number];
  target: z.infer<typeof projectType>;
  focusTarget?: string;
}) {
  const navigate = useNavigate();
  const navigateSettings = useSettingsNavigate();
  const settingsOpen = useLocation({
    select: (location) => location.search.settings !== undefined,
  });

  function clearConfirmation() {
    return settingsOpen
      ? navigateSettings({ confirmType: undefined }, true)
      : navigate({
          to: '.',
          search: (previous) => ({
            ...previous,
            panel: undefined,
            type: undefined,
          }),
        });
  }

  const queryClient = useQueryClient();
  const before = projectTypes[project.type];
  const after = projectTypes[target];
  const hidden = before.tools.filter((tool) => !after.tools.includes(tool));
  const added = after.tools.filter((tool) => !before.tools.includes(tool));
  const supportsNotes = target === 'application' || target === 'api';
  const releases = useQuery({
    ...releasesQueryOptions(project.id),
    enabled: supportsPages(project.type) && !supportsPages(target),
  });
  const takenDown = !!releases.data?.liveReleaseId;
  const mutation = useMutation({
    mutationFn: changeProjectType,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['applications'] });
      await queryClient.invalidateQueries({
        queryKey: ['releases', project.id],
      });
      await clearConfirmation();
    },
  });

  function close() {
    if (!mutation.isPending) {
      void clearConfirmation();
    }
  }

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
    >
      <AlertDialogContent
        className='flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 data-[size=default]:sm:max-w-xl'
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById(focusTarget)?.focus();
        }}
      >
        <AlertDialogHeader className='shrink-0 px-6 pt-5 pb-4'>
          <AlertDialogTitle>Change to {after.label}?</AlertDialogTitle>
          <AlertDialogDescription>
            Update how {project.name} is used. Your data stays with this
            project.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className='min-h-0 space-y-4 overflow-y-auto px-6 pb-5'>
          <figure
            aria-label={`Project type changes from ${before.label} to ${after.label}`}
            className='grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl bg-muted/50 p-3'
          >
            <div className='flex items-center gap-3 rounded-lg border bg-card p-3'>
              <before.icon className='size-5 shrink-0 text-muted-foreground' />
              <div>
                <p className='text-xs text-muted-foreground'>Current</p>
                <p className='text-sm font-medium'>{before.label}</p>
              </div>
            </div>
            <ArrowRight
              className='size-5 text-muted-foreground'
              aria-hidden='true'
            />
            <div className='flex items-center gap-3 rounded-lg border border-primary/30 bg-card p-3'>
              <after.icon className='size-5 shrink-0 text-primary' />
              <div>
                <p className='text-xs text-muted-foreground'>After change</p>
                <p className='text-sm font-medium'>{after.label}</p>
              </div>
            </div>
          </figure>
          <section aria-label='Preserved project data' className='space-y-3'>
            <h3 className='flex items-center gap-2 text-sm font-medium'>
              <ShieldCheck className='size-4 text-emerald-600' />
              Everything you have stays
            </h3>
            <div className='flex flex-wrap gap-2 text-xs text-muted-foreground'>
              <div className='flex items-center gap-2 rounded-md border px-3 py-2'>
                <FileText className='size-4 shrink-0' />
                Content
              </div>
              <div className='flex items-center gap-2 rounded-md border px-3 py-2'>
                <Database className='size-4 shrink-0' />
                Data &amp; setup
              </div>
              <div className='flex items-center gap-2 rounded-md border px-3 py-2'>
                <Users className='size-4 shrink-0' />
                People &amp; access
              </div>
            </div>
          </section>
          <div className='grid gap-4 sm:grid-cols-2'>
            <section className='space-y-2'>
              <h3 className='flex items-center gap-2 text-sm font-medium'>
                <Check className='size-4 text-emerald-600' />
                Tool areas · planned
              </h3>
              <ul className='space-y-1 text-sm text-muted-foreground'>
                {after.tools.map((tool) => (
                  <li key={tool} className='flex items-center gap-2'>
                    <Check className='size-3 shrink-0' />
                    <span>
                      {tool}
                      {added.includes(tool) ? ' · added' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <section className='space-y-2'>
              <h3 className='flex items-center gap-2 text-sm font-medium'>
                <Pause className='size-4 text-amber-600' />
                Hidden in this type
              </h3>
              {hidden.length ? (
                <ul className='space-y-1 text-sm text-muted-foreground'>
                  {hidden.map((tool) => (
                    <li key={tool} className='flex items-center gap-2'>
                      <Pause className='size-3 shrink-0' />
                      {tool}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className='text-sm text-muted-foreground'>
                  No current tool areas are hidden.
                </p>
              )}
            </section>
          </div>
          <p className='rounded-lg border p-3 text-sm text-muted-foreground'>
            {supportsNotes
              ? 'Compatible Notes installations can run with their current permissions.'
              : 'Notes will pause. Your notes and setup stay saved.'}{' '}
            Switch back to restore compatible features.
          </p>
          {takenDown && (
            <p className='rounded-lg border border-amber-500/40 p-3 text-sm'>
              {after.label} projects have no pages, so the published site goes
              offline. Its releases stay saved for when you switch back and
              publish again.
            </p>
          )}
          {mutation.isError && (
            <p role='alert' className='text-sm text-destructive'>
              Could not change the type. Refresh the project and try again.
            </p>
          )}
        </div>
        <AlertDialogFooter className='shrink-0 border-t bg-background px-6 py-4'>
          <AlertDialogCancel disabled={mutation.isPending}>
            Keep {before.label}
          </AlertDialogCancel>
          <Button
            disabled={mutation.isPending}
            onClick={() =>
              mutation.mutate({
                data: {
                  id: project.id,
                  expectedRevision: project.configurationRevision,
                  type: target,
                },
              })
            }
          >
            {mutation.isPending ? 'Changing…' : `Change to ${after.label}`}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
