import { useForm } from '@tanstack/react-form';
import type { ThemeProposal } from '@texivora/theme-import/proposal';
import {
  acceptChanges,
  replacedBy,
  type ThemeChange,
  themeChanges,
} from '@texivora/theme-import/proposal';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import { Label } from '@texivora/ui/components/label';
import {
  ResponsiveDialogBody,
  ResponsiveDialogFooter,
} from '@texivora/ui/components/responsive-dialog';
import { useId } from 'react';
import { DiscardDraft } from '../../../../-components/agent-drafts/discard';
import type { DiscardedDraft } from '../../../../-utils/agent-drafts';
import { useThemeFormContext } from '../editor';
import { isInPreview } from '../preview';
import {
  TokenList,
  TokenRow,
  TokenSection,
  TokenSectionTitle,
} from '../token-section';
import { ThemeChangeDetails } from './change-details';
import { ThemeComparison, ThemeReviewLayout } from './layout';

const sections = [
  { kind: 'colors', title: 'Colors' },
  { kind: 'spacing', title: 'Spacing' },
  { kind: 'radii', title: 'Corner radii' },
  { kind: 'textStyles', title: 'Text styles' },
  { kind: 'colorScheme', title: 'Published site' },
] as const;

function keyOf({ kind, id }: ThemeChange) {
  return `${kind}/${id}`;
}

function acceptLabel(chosen: number, all: number) {
  return chosen === all ? 'Accept all' : `Accept ${chosen} of ${all}`;
}

/**
 * Every change an agent proposed, before and after, to take all of them or
 * only some. Accepting saves the theme, unless it already has unsaved edits:
 * then the changes join those.
 */
export function ThemeChanges({
  proposal,
  draft,
  onClose,
}: {
  proposal: ThemeProposal;
  draft: DiscardedDraft;
  onClose: () => void;
}) {
  const { form: themeForm, replace, unsaved } = useThemeFormContext();
  const theme = themeForm.state.values;
  const changes = themeChanges(proposal);
  const accepted = (keys: string[]) =>
    acceptChanges(
      theme,
      changes.filter((change) => keys.includes(keyOf(change))),
    );
  const form = useForm({
    defaultValues: { chosen: changes.map(keyOf) },
    onSubmit: ({ value }) => {
      replace(accepted(value.chosen), draft.id);
      onClose();

      if (!unsaved) {
        void themeForm.handleSubmit({ proposalId: draft.id });
      }
    },
  });

  return (
    <form
      className='contents'
      onSubmit={(event) => {
        event.preventDefault();
        // The dialog is inside the theme's own form as React sees it.
        event.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <ResponsiveDialogBody>
        <ThemeReviewLayout>
          <form.Field name='chosen'>
            {({ state, handleChange }) => (
              <div className='space-y-4'>
                <ChangeToggle
                  checked={
                    state.value.length === changes.length ||
                    (state.value.length > 0 && 'indeterminate')
                  }
                  onChange={(checked) =>
                    handleChange(checked ? changes.map(keyOf) : [])
                  }
                >
                  All changes
                </ChangeToggle>
                {sections.map(({ kind, title }) => {
                  const inSection = changes.filter(
                    (change) => change.kind === kind,
                  );

                  return (
                    inSection.length > 0 && (
                      <TokenSection key={kind}>
                        <TokenSectionTitle>{title}</TokenSectionTitle>
                        <TokenList>
                          {inSection.map((change) => {
                            const key = keyOf(change);

                            return (
                              <TokenRow
                                key={key}
                                className='flex-col items-stretch p-3'
                              >
                                <ChangeToggle
                                  checked={state.value.includes(key)}
                                  onChange={(checked) =>
                                    handleChange((chosen) =>
                                      checked
                                        ? [...chosen, key]
                                        : chosen.filter((item) => item !== key),
                                    )
                                  }
                                >
                                  {change.name}
                                  {!change.before && (
                                    <Badge variant='success'>New</Badge>
                                  )}
                                </ChangeToggle>
                                <div className='pl-6'>
                                  <ThemeChangeDetails
                                    change={change}
                                    replaced={replacedBy(theme, change)}
                                  />
                                </div>
                              </TokenRow>
                            );
                          })}
                        </TokenList>
                      </TokenSection>
                    )
                  );
                })}
              </div>
            )}
          </form.Field>
          <form.Subscribe selector={(state) => state.values.chosen}>
            {(chosen) => (
              <ThemeComparison
                before={theme}
                after={accepted(chosen)}
                unseen={changes
                  .filter(
                    (change) =>
                      chosen.includes(keyOf(change)) &&
                      !isInPreview(theme, change),
                  )
                  .map(({ name }) => name)}
              />
            )}
          </form.Subscribe>
        </ThemeReviewLayout>
      </ResponsiveDialogBody>
      <form.Subscribe selector={(state) => state.values.chosen.length}>
        {(chosen) => (
          <ResponsiveDialogFooter className='sm:items-center'>
            <p className='mr-auto text-xs text-muted-foreground'>
              {unsaved
                ? 'These join your unsaved changes, until you save the theme.'
                : chosen < changes.length &&
                  'The changes you leave out are discarded.'}
            </p>
            <DiscardDraft draft={draft} onDiscarded={onClose} />
            <Button
              type='submit'
              size='sm'
              disabled={chosen === 0}
              className='cursor-pointer'
            >
              {acceptLabel(chosen, changes.length)}
            </Button>
          </ResponsiveDialogFooter>
        )}
      </form.Subscribe>
    </form>
  );
}

function ChangeToggle({
  checked,
  onChange,
  children,
}: {
  checked: boolean | 'indeterminate';
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
}) {
  const id = useId();

  return (
    <div className='flex items-center gap-2'>
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(next) => onChange(next === true)}
      />
      <Label htmlFor={id} className='cursor-pointer'>
        {children}
      </Label>
    </div>
  );
}
