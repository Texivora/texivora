import {
  applyImport,
  type ImportedTheme,
  newTokens,
} from '@texivora/theme-import';
import { Button } from '@texivora/ui/components/button';
import {
  ResponsiveDialogBody,
  ResponsiveDialogFooter,
} from '@texivora/ui/components/responsive-dialog';
import { ArrowRight } from 'lucide-react';
import { newTokenId } from '../../../-utils/theme';
import { colorSchemes, useThemeFormContext } from '../editor';
import {
  TokenList,
  TokenRow,
  TokenSection,
  TokenSectionTitle,
} from '../token-section';
import { ChoiceSwitch } from './choice-switch';
import { themeImport } from './form';
import { tokenGroups } from './token-groups';
import { TokenMatch } from './token-match';
import { ImportValue } from './value';

/** How many names of values left out are listed. */
const listed = 8;

/**
 * The second step: compares the values that were read to the theme, token by
 * token, and puts the chosen ones in the draft. Nothing is saved here.
 */
export const ThemeMatchStep = themeImport.createComponent({
  stepData: ['step2'],
  // See the first step.
  formLibrary: false,
  render: function ThemeMatchStep(
    { Form, Selector },
    {
      imported,
      onBack,
      onApply,
    }: {
      imported: ImportedTheme;
      /** Goes back to choosing a source, when there was one to choose. */
      onBack: (() => void) | undefined;
      onApply: () => void;
    },
  ) {
    const { form: themeForm, replace } = useThemeFormContext();
    const theme = themeForm.state.values;

    function apply() {
      const { matches, addRest, useScheme } =
        themeImport.stepSchema.value.step2.fields;

      replace(
        applyImport(theme, imported, {
          matches: matches.defaultValue,
          addRest: addRest.defaultValue,
          useScheme: useScheme.defaultValue,
          newId: newTokenId,
        }),
      );
      onApply();
    }

    return (
      <Form onSubmit={apply}>
        <ResponsiveDialogBody className='space-y-4'>
          {tokenGroups(theme, imported).map(
            ({ kind, title, tokens, values }) => (
              <TokenSection key={kind}>
                <TokenSectionTitle>{title}</TokenSectionTitle>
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
                      <TokenMatch
                        token={token}
                        values={values}
                        hasDark={imported.hasDark}
                      />
                    </TokenRow>
                  ))}
                </TokenList>
              </TokenSection>
            ),
          )}
          {/* How many values are left depends on the matches chosen above. */}
          <Selector
            selector={({ step2 }) =>
              Object.values(
                newTokens(theme, imported, step2.fields.matches.defaultValue),
              ).flat().length
            }
          >
            {(count) =>
              count > 0 && (
                <ChoiceSwitch
                  field='addRest'
                  text={
                    count === 1
                      ? 'Add the other value as a new token'
                      : `Add the other ${count} values as new tokens`
                  }
                />
              )
            }
          </Selector>
          {imported.colorScheme &&
            imported.colorScheme !== theme.colorScheme && (
              <ChoiceSwitch
                field='useScheme'
                text={`Change published colors to “${colorSchemes[imported.colorScheme]}”`}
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
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          {onBack && (
            <Button
              type='button'
              variant='outline'
              className='cursor-pointer'
              onClick={onBack}
            >
              Back
            </Button>
          )}
          <Button type='submit' className='cursor-pointer'>
            Apply to draft
          </Button>
        </ResponsiveDialogFooter>
      </Form>
    );
  },
});
