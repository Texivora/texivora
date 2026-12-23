import {
  applyImport,
  fontTargets,
  type ImportedTheme,
  suggestMatches,
} from '@texivora/theme-import';
import { Button } from '@texivora/ui/components/button';
import {
  ResponsiveDialogBody,
  ResponsiveDialogFooter,
} from '@texivora/ui/components/responsive-dialog';
import { ArrowRight } from 'lucide-react';
import { newTokenId } from '../../-utils/theme';
import { colorSchemes, useThemeFormContext } from './editor';
import { ThemeImportChoice } from './import-choice';
import type { ThemeImportForm } from './import-form';
import { ThemeImportRest } from './import-rest';
import { ThemeImportSwitch } from './import-switch';
import { ImportValue } from './import-value';
import {
  TokenList,
  TokenRow,
  TokenSection,
  TokenSectionTitle,
} from './token-section';

const importFormId = 'theme-import';
const kinds = {
  colors: 'Colors',
  fonts: 'Fonts',
  textStyles: 'Text styles',
  radii: 'Radii',
  spacing: 'Spacing',
} as const;
/** How many names of values left out are listed. */
const listed = 8;

/**
 * The second step: compares the values that were read to the theme, token by
 * token, and puts the chosen ones in the draft. Nothing is saved here.
 */
export function ThemeImportMatch({
  form,
  imported,
  onBack,
  onClose,
}: {
  form: ThemeImportForm;
  imported: ImportedTheme;
  onBack: () => void;
  onClose: () => void;
}) {
  const { form: themeForm, replace } = useThemeFormContext();
  const theme = themeForm.state.values;
  const suggested = suggestMatches(theme, imported);
  const body = theme.textStyles.find((token) => token.role === 'body');
  const heading = theme.textStyles.find((token) => token.role === 'heading1');
  const font = (id: string, name: string, family = 'sans-serif') => ({
    id,
    name,
    family,
    original: '',
  });
  const targets = {
    ...theme,
    fonts: [
      font(fontTargets.heading, 'Headings', heading?.fontFamily),
      font(fontTargets.body, 'Body', body?.fontFamily),
    ] as const,
  };

  function apply() {
    const { matches, addRest, useScheme } = form.stepSchema.value.step2.fields;

    replace(
      applyImport(theme, imported, {
        matches: matches.defaultValue,
        addRest: addRest.defaultValue,
        useScheme: useScheme.defaultValue,
        newId: newTokenId,
      }),
    );
    onClose();
  }

  /** The tokens with a set purpose, and those the file has a value for. */
  function rows(kind: keyof typeof kinds) {
    return imported[kind].length === 0
      ? []
      : targets[kind].filter(
          (token) =>
            kind === 'fonts' ||
            ('role' in token && token.role) ||
            suggested[token.id] !== undefined,
        );
  }

  return (
    <>
      <ResponsiveDialogBody>
        <form
          id={importFormId}
          aria-label='Import theme'
          className='space-y-4'
          onSubmit={(event) => {
            event.preventDefault();
            // The dialog is drawn inside the theme's own form.
            event.stopPropagation();
            apply();
          }}
        >
          {(Object.keys(kinds) as (keyof typeof kinds)[]).map((kind) => {
            const tokens = rows(kind);

            return (
              tokens.length > 0 && (
                <TokenSection key={kind}>
                  <TokenSectionTitle>{kinds[kind]}</TokenSectionTitle>
                  <TokenList>
                    {tokens.map((token) => (
                      <TokenRow key={token.id} className='flex-nowrap'>
                        <span className='w-28 shrink-0 truncate text-sm'>
                          {token.name}
                        </span>
                        <span className='flex w-20 shrink-0 justify-end truncate text-xs'>
                          {'family' in token ? (
                            <span className='truncate text-muted-foreground'>
                              {token.family}
                            </span>
                          ) : 'fontSize' in token ? (
                            <ImportValue
                              value={{
                                fontSize: token.fontSize,
                                fontWeight: token.fontWeight,
                              }}
                            />
                          ) : (
                            <ImportValue value={token} />
                          )}
                        </span>
                        <ArrowRight
                          aria-hidden
                          className='size-3.5 shrink-0 text-muted-foreground'
                        />
                        <ThemeImportChoice
                          form={form}
                          token={token}
                          values={imported[kind]}
                          hasDark={imported.hasDark}
                        />
                      </TokenRow>
                    ))}
                  </TokenList>
                </TokenSection>
              )
            );
          })}
          <ThemeImportRest form={form} imported={imported} />
          {imported.colorScheme &&
            imported.colorScheme !== theme.colorScheme && (
              <ThemeImportSwitch
                instance={form}
                field='useScheme'
                label={`Change published colors to “${colorSchemes[imported.colorScheme]}”`}
              />
            )}
          {imported.leftOut.length > 0 && (
            <p className='text-xs text-muted-foreground'>
              Not imported: {imported.leftOut.slice(0, listed).join(', ')}
              {imported.leftOut.length > listed &&
                ` and ${imported.leftOut.length - listed} more`}
              .
            </p>
          )}
        </form>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button
          type='button'
          variant='outline'
          className='cursor-pointer'
          onClick={onBack}
        >
          Back
        </Button>
        <Button type='submit' form={importFormId} className='cursor-pointer'>
          Apply to draft
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}
