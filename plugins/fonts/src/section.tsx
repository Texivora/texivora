import {
  ActionRow,
  ActionRowAction,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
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
      className='cursor-pointer'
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
    <ActionRowAction
      problem={remove.isError ? reasonOf(remove.error) : undefined}
    >
      <RemoveButton
        aria-label={`Remove ${name}`}
        title='Text that uses it keeps it'
        disabled={remove.isPending}
        onClick={() => remove.mutate(id)}
      />
    </ActionRowAction>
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
      <ActionRow>
        <ActionRowTitle>
          <span
            // Studio loads the fonts of the project.
            style={{ fontFamily: `"${name}", ${family.split(', ').at(-1)}` }}
          >
            {name}
          </span>
        </ActionRowTitle>
        <ActionRowDescription>{license}</ActionRowDescription>
        {canRemove && <RemoveFont projectId={projectId} font={font} />}
      </ActionRow>
    </SettingsItem>
  );
}

function LoadingFont() {
  const canRemove = useAllowed(fonts, 'remove');

  return (
    <SettingsItem>
      <ActionRow>
        <ActionRowTitle>
          <Skeleton className='my-0.75 h-3.5 w-32' />
        </ActionRowTitle>
        <ActionRowDescription>
          <Skeleton className='my-0.5 h-3 w-24' />
        </ActionRowDescription>
        {canRemove && (
          <ActionRowAction>
            <RemoveButton aria-label='Remove' disabled />
          </ActionRowAction>
        )}
      </ActionRow>
    </SettingsItem>
  );
}

function AddedFonts({ projectId }: { projectId: string }) {
  const { data: added, isError, refetch } = useAddedFonts(projectId);

  if (isError) {
    return (
      <SettingsItem>
        <ActionRow>
          <ActionRowTitle>
            <span role='alert'>Unable to load the project’s fonts.</span>
          </ActionRowTitle>
          <ActionRowAction>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => void refetch()}
            >
              Retry
            </Button>
          </ActionRowAction>
        </ActionRow>
      </SettingsItem>
    );
  }

  if (!added) {
    return <LoadingFont />;
  }

  if (added.length === 0) {
    return (
      <SettingsItem>
        <ActionRow>
          <ActionRowDescription>
            Text can use the fonts that every device has. Others that you add
            show here.
          </ActionRowDescription>
        </ActionRow>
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
