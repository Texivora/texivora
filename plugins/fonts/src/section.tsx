import { useAllowed } from '@texivora/plugin-sdk-react';
import {
  SettingsHeader,
  SettingsItem,
  SettingsList,
  SettingsSection,
} from '@texivora/settings-ui-plugin';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Plus, Trash2 } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { FontDialog } from './font-dialog';
import { type AddedFont, fonts } from './index';
import {
  reasonOf,
  useAddedFonts,
  useCanSearch,
  useRemoveFont,
} from './use-fonts';

function RemoveButton(props: ComponentProps<typeof Button>) {
  return (
    <Button
      type='button'
      variant='ghost'
      size='icon-sm'
      className='ml-auto cursor-pointer'
      {...props}
    >
      <Trash2 />
    </Button>
  );
}

function RemoveFont({
  projectId,
  font: { id, name },
}: {
  projectId: string;
  font: AddedFont;
}) {
  const remove = useRemoveFont(projectId);

  return (
    <>
      {remove.isError && (
        <span role='alert' className='text-xs text-destructive'>
          {reasonOf(remove.error)}
        </span>
      )}
      <RemoveButton
        aria-label={`Remove ${name}`}
        title='Text that uses it keeps it'
        disabled={remove.isPending}
        onClick={() => remove.mutate(id)}
      />
    </>
  );
}

function AddedFontItem({
  projectId,
  font,
}: {
  projectId: string;
  font: AddedFont;
}) {
  const { name, family, license } = font;
  const canRemove = useAllowed(fonts, 'remove');

  return (
    <SettingsItem>
      <span
        className='min-w-0 truncate text-base'
        // Studio loads the fonts of the project.
        style={{ fontFamily: `"${name}", ${family.split(', ').at(-1)}` }}
      >
        {name}
      </span>
      <span className='shrink-0 text-xs text-muted-foreground'>{license}</span>
      {canRemove && <RemoveFont projectId={projectId} font={font} />}
    </SettingsItem>
  );
}

function LoadingFont() {
  const canRemove = useAllowed(fonts, 'remove');

  return (
    <SettingsItem>
      <Skeleton className='h-5 w-32' />
      <Skeleton className='h-4 w-24' />
      {canRemove && <RemoveButton aria-label='Remove' disabled />}
    </SettingsItem>
  );
}

function AddedFonts({ projectId }: { projectId: string }) {
  const { data: added, isError, refetch } = useAddedFonts(projectId);

  if (isError) {
    return (
      <SettingsItem>
        <span role='alert'>Unable to load the project’s fonts.</span>
        <Button
          type='button'
          variant='link'
          size='sm'
          onClick={() => void refetch()}
        >
          Retry
        </Button>
      </SettingsItem>
    );
  }

  if (!added) {
    return <LoadingFont />;
  }

  if (added.length === 0) {
    return (
      <SettingsItem>
        <span className='text-xs text-muted-foreground'>
          Text can use the fonts that every device has. Others that you add show
          here.
        </span>
      </SettingsItem>
    );
  }

  return added.map((font) => (
    <AddedFontItem key={font.id} projectId={projectId} font={font} />
  ));
}

function AddButton(props: ComponentProps<typeof Button>) {
  return (
    <Button
      type='button'
      variant='ghost'
      size='sm'
      className='cursor-pointer'
      {...props}
    >
      <Plus />
      Add font
    </Button>
  );
}

/** What of the section the person can use, or nothing if that is none of it. */
function Section({ add, children }: { add: ReactNode; children: ReactNode }) {
  const canSee = useAllowed(fonts, 'added');
  const canSearch = useCanSearch();
  const canUpload = useAllowed(fonts, 'upload');
  const canAdd = canSearch || canUpload;

  return (
    (canSee || canAdd) && (
      <SettingsSection title='Fonts'>
        <SettingsHeader title='Fonts'>{canAdd && add}</SettingsHeader>
        {canSee && <SettingsList>{children}</SettingsList>}
      </SettingsSection>
    )
  );
}

/** The fonts of a project, beside the tokens of its theme. */
export function FontsSection({ projectId }: { projectId: string }) {
  return (
    <Section
      add={
        <FontDialog projectId={projectId}>
          <AddButton />
        </FontDialog>
      }
    >
      <AddedFonts projectId={projectId} />
    </Section>
  );
}

export function FontsLoading() {
  return (
    <Section add={<AddButton disabled />}>
      <LoadingFont />
    </Section>
  );
}
