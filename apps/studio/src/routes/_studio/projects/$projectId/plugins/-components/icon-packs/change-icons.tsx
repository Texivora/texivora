import { useMutation, useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import {
  addIcons,
  applyChange,
  noChange,
  toggleIcon,
} from '@texivora/icons-plugin';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { useMemo, useState } from 'react';
import { notify } from '../../../../../-utils/notify';
import {
  changeIconsMutationOptions,
  packContentQueryOptions,
  readSvgFilesMutationOptions,
} from '../../../../-utils/icon-packs';
import type { ProjectPlugin } from '../../../../-utils/plugins';
import { IconChoice, IconChoiceSkeleton } from './icon-choice';
import { PackProgress } from './pack-progress';
import { SvgDrop } from './svg-drop';
import { LeftOutFiles } from './svg-pack-preview';
import { TextColorField } from './text-color-field';

const pluginRoute = getRouteApi(
  '/_studio/projects/$projectId/plugins/$pluginId',
);

/** Changes the icons of a pack that the workspace's owner brought. */
export function ChangeIcons({ plugin }: { plugin: ProjectPlugin }) {
  const { edit } = pluginRoute.useSearch();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  // An open pack stays as its makers published it.
  if (!plugin.editable || plugin.origin) {
    return null;
  }

  function show(open: boolean) {
    void navigate({
      to: '.',
      replace: !open,
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        edit: open ? ('icons' as const) : undefined,
      }),
    });
  }

  return (
    <>
      <Button
        size='sm'
        variant='outline'
        className='cursor-pointer'
        onClick={() => show(true)}
      >
        Change icons
      </Button>
      {/* The browser does the work, so it can't be closed until it is done. */}
      <Dialog
        open={edit === 'icons'}
        onOpenChange={(open) => !saving && show(open)}
      >
        <DialogContent className='flex h-[90vh] flex-col sm:max-w-2xl'>
          <DialogHeader>
            <DialogTitle>Change the icons of {plugin.name}</DialogTitle>
            <DialogDescription>
              Every project that has it gets these changes. Published sites
              follow when you publish them again.
            </DialogDescription>
          </DialogHeader>
          <PackIconsForm
            plugin={plugin}
            onSavingChange={setSaving}
            onDone={() => show(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** How many of something there are, or nothing for none. */
function counted(count: number, what: string) {
  return count > 0 ? [`${count.toLocaleString()} ${what}`] : [];
}

/** The icons of the pack while they load. They can't be changed yet. */
function PackIconsFormSkeleton({ onCancel }: { onCancel: () => void }) {
  return (
    <>
      <div
        role='status'
        aria-label='Loading the icons'
        className='flex min-h-0 flex-1 flex-col gap-4'
      >
        <div inert className='inert:opacity-60'>
          <SvgDrop className='py-3' onFiles={() => undefined} />
        </div>
        <IconChoiceSkeleton />
      </div>
      <DialogFooter className='items-center'>
        <Skeleton className='mr-auto h-3.5 w-20' />
        <Button variant='ghost' className='cursor-pointer' onClick={onCancel}>
          Cancel
        </Button>
        <Button disabled>Save</Button>
      </DialogFooter>
    </>
  );
}

function PackIconsForm({
  plugin,
  onSavingChange,
  onDone,
}: {
  plugin: ProjectPlugin;
  onSavingChange: (saving: boolean) => void;
  onDone: () => void;
}) {
  const { projectId } = pluginRoute.useParams();
  // The version this began with, so that one saved elsewhere meanwhile is not
  // overwritten: saving is refused then.
  const [started] = useState(plugin);
  const content = useQuery(packContentQueryOptions(projectId, started));
  const [change, setChange] = useState(noChange);
  const [progress, setProgress] = useState<number | null>(null);
  const read = useMutation({
    ...readSvgFilesMutationOptions(setProgress),
    onMutate: () => setProgress(null),
    onSuccess: ({ icons }) => setChange((current) => addIcons(current, icons)),
  });
  const save = useMutation({
    ...changeIconsMutationOptions(projectId, plugin.id, setProgress),
    onMutate: () => {
      setProgress(null);
      onSavingChange(true);
    },
    onSettled: () => onSavingChange(false),
  });
  const current = content.data?.icons;
  const changed = useMemo(
    () => current && applyChange(current, change),
    [current, change],
  );

  if (content.isError) {
    return (
      <div role='alert' className='space-y-2 text-sm'>
        <p>{content.error.message}</p>
        <Button size='sm' onClick={() => void content.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (!content.data || !changed) {
    return <PackIconsFormSkeleton onCancel={onDone} />;
  }

  const { version } = content.data;
  const { total, added, replaced, removed } = changed.counts;
  const summary = [
    ...counted(added, 'new'),
    ...counted(replaced, 'replaced'),
    ...counted(removed, 'removed'),
  ];

  return (
    <>
      {/* What is changed while it is being saved would be lost. */}
      <div
        inert={save.isPending}
        className='flex min-h-0 flex-1 flex-col gap-4 inert:opacity-60'
      >
        {read.isPending ? (
          <PackProgress label='Reading the files' percent={progress} />
        ) : (
          <SvgDrop className='py-3' onFiles={(files) => read.mutate(files)} />
        )}
        {read.isError && (
          <p role='alert' className='text-sm text-destructive'>
            {read.error.message}
          </p>
        )}
        {read.data && <LeftOutFiles files={read.data.leftOut} />}
        {change.added.some(({ icon }) => icon.textBody) && (
          <TextColorField
            checked={change.textColor}
            onChange={(textColor) => setChange({ ...change, textColor })}
          />
        )}
        <IconChoice
          icons={changed.icons}
          added={change.added.map(({ name }) => name)}
          removed={change.removed}
          onToggle={(name) => setChange(toggleIcon(change, name))}
        />
      </div>
      {save.isError && (
        <p role='alert' className='text-sm text-destructive'>
          Nothing was saved. {save.error.message}
        </p>
      )}
      {save.isPending ? (
        <PackProgress label='Saving the icons' percent={progress} />
      ) : (
        <DialogFooter className='items-center'>
          <p role='status' className='mr-auto text-sm text-muted-foreground'>
            {total.toLocaleString()} {total === 1 ? 'icon' : 'icons'}
            {summary.length > 0 && `: ${summary.join(', ')}`}
          </p>
          <Button variant='ghost' className='cursor-pointer' onClick={onDone}>
            Cancel
          </Button>
          <Button
            className='cursor-pointer'
            disabled={summary.length === 0 || total === 0 || read.isPending}
            onClick={() =>
              save.mutate(
                { version, icons: changed.kept },
                {
                  onSuccess: () => {
                    notify.success(`Saved the icons of ${plugin.name}`);
                    onDone();
                  },
                },
              )
            }
          >
            Save
          </Button>
        </DialogFooter>
      )}
    </>
  );
}
