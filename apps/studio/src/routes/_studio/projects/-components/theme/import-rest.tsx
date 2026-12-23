import { type ImportedTheme, newTokens } from '@texivora/theme-import';
import { useThemeFormContext } from './editor';
import type { ThemeImportForm } from './import-form';
import { ThemeImportSwitch } from './import-switch';

/** Whether values no token takes are added as tokens of their own. */
export function ThemeImportRest({
  form,
  imported,
}: {
  form: ThemeImportForm;
  imported: ImportedTheme;
}) {
  const { form: themeForm } = useThemeFormContext();
  const count = form.context.useMultiStepFormData(
    ({ stepSchema }) =>
      Object.values(
        newTokens(
          themeForm.state.values,
          imported,
          stepSchema.value.step2.fields.matches.defaultValue,
        ),
      ).flat().length,
  );

  return (
    count > 0 && (
      <ThemeImportSwitch
        instance={form}
        field='addRest'
        label={
          count === 1
            ? 'Add the other value as a new token'
            : `Add the other ${count} values as new tokens`
        }
      />
    )
  );
}
