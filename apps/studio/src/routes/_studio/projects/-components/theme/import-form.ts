import { defineMultiStepForm } from '@jfdevelops/react-multi-step-form';
import type { ImportedTheme, ThemeMatches } from '@texivora/theme-import';

export type ThemeSource = {
  imported: ImportedTheme;
  /** The website it was read from, unless it is a file. */
  site?: string;
};

const noMatches: ThemeMatches = {};

const importDefinition = defineMultiStepForm({
  steps: {
    step1: {
      title: 'Choose where the theme comes from',
      fields: { address: { defaultValue: '' } },
    },
    step2: {
      title: 'Choose what to take',
      fields: {
        matches: { defaultValue: noMatches },
        addRest: { defaultValue: true },
        useScheme: { defaultValue: true },
      },
    },
  },
});

/** Makes the inputs that work on any import. */
export const importFields = importDefinition.configure();

/** The address and choices of an import. Each opened dialog has its own. */
export function createThemeImport() {
  return importDefinition.configure()().withContext();
}

export type ThemeImportForm = ReturnType<typeof createThemeImport>;
