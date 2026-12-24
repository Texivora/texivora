import { useForm } from '@tanstack/react-form';
import {
  applyImport,
  fontTargets,
  type ImportedTheme,
  newTokens,
  suggestMatches,
} from '@texivora/theme-import';
import { Button } from '@texivora/ui/components/button';
import { Label } from '@texivora/ui/components/label';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Switch } from '@texivora/ui/components/switch';
import { ArrowRight } from 'lucide-react';
import { useId } from 'react';
import { newTokenId } from '../../-utils/theme';
import { colorSchemes, useThemeFormContext } from './editor';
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
/** The choice that leaves a token as it is. */
const keep = 'keep';
/** How many names of values left out are listed. */
const listed = 8;

/**
 * Compares the values read from a file or a website to the theme, token by token, and puts
 * the chosen ones in the draft. Nothing is saved here.
 */
export function ThemeImportDialog({
  imported,
  site,
  onClose,
}: {
  imported: ImportedTheme;
  /** The website the values were read from, when not from a file. */
  site?: string | undefined;
  onClose: () => void;
}) {
  const { form: themeForm, replace } = useThemeFormContext();
  const theme = themeForm.state.values;
  const suggested = suggestMatches(theme, imported);
  const restId = useId();
  const schemeId = useId();
  const form = useForm({
    defaultValues: {
      matches: suggested,
      // A website names plenty that is not part of its design.
      addRest: site === undefined,
      useScheme: true,
    },
    onSubmit: ({ value }) => {
      replace(applyImport(theme, imported, { ...value, newId: newTokenId }));
      onClose();
    },
  });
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
    <ResponsiveDialog open onOpenChange={(open) => !open && onClose()}>
      <ResponsiveDialogContent className={{ dialog: 'sm:max-w-xl' }}>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Import theme</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {site && `Read from ${site}. `}
            Choose what replaces each part of your theme.
            {imported.colors.length > 0 &&
              !imported.hasDark &&
              ` The ${site ? 'site' : 'file'} has no dark version, so your dark colors stay.`}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          <form
            id={importFormId}
            aria-label='Import theme'
            className='space-y-4'
            onSubmit={(event) => {
              event.preventDefault();
              // The dialog is drawn inside the theme's own form.
              event.stopPropagation();
              void form.handleSubmit();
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
                          <form.Field name={`matches.${token.id}`}>
                            {(field) => (
                              <Select
                                value={field.state.value ?? keep}
                                onValueChange={(value) =>
                                  field.handleChange(
                                    value === keep ? undefined : value,
                                  )
                                }
                              >
                                <SelectTrigger
                                  aria-label={`${token.name} becomes`}
                                  size='sm'
                                  className='min-w-0 flex-1 cursor-pointer text-xs'
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem
                                    value={keep}
                                    className='cursor-pointer'
                                  >
                                    Keep as it is
                                  </SelectItem>
                                  {imported[kind].map((value) => (
                                    <SelectItem
                                      key={value.key}
                                      value={value.key}
                                      className='cursor-pointer'
                                    >
                                      <ImportValue
                                        value={value}
                                        dark={imported.hasDark}
                                      />
                                      {'original' in value
                                        ? value.original
                                        : value.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                          </form.Field>
                        </TokenRow>
                      ))}
                    </TokenList>
                  </TokenSection>
                )
              );
            })}
            <form.Subscribe selector={(state) => state.values.matches}>
              {(matches) => {
                const rest = Object.values(
                  newTokens(theme, imported, matches),
                ).flat();

                return (
                  rest.length > 0 && (
                    <form.Field name='addRest'>
                      {(field) => (
                        <div className='flex items-center justify-between gap-4'>
                          <Label htmlFor={restId}>
                            {rest.length === 1
                              ? 'Add the other value as a new token'
                              : `Add the other ${rest.length} values as new tokens`}
                          </Label>
                          <Switch
                            id={restId}
                            checked={field.state.value}
                            onCheckedChange={field.handleChange}
                          />
                        </div>
                      )}
                    </form.Field>
                  )
                );
              }}
            </form.Subscribe>
            {imported.colorScheme &&
              imported.colorScheme !== theme.colorScheme && (
                <form.Field name='useScheme'>
                  {(field) => (
                    <div className='flex items-center justify-between gap-4'>
                      <Label htmlFor={schemeId}>
                        {`Change published colors to “${colorSchemes[imported.colorScheme!]}”`}
                      </Label>
                      <Switch
                        id={schemeId}
                        checked={field.state.value}
                        onCheckedChange={field.handleChange}
                      />
                    </div>
                  )}
                </form.Field>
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
          <ResponsiveDialogClose asChild>
            <Button type='button' variant='outline' className='cursor-pointer'>
              Cancel
            </Button>
          </ResponsiveDialogClose>
          <Button type='submit' form={importFormId} className='cursor-pointer'>
            Apply to draft
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
