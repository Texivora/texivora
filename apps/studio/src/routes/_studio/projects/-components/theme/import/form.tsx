import { defineMultiStepForm } from '@jfdevelops/react-multi-step-form';
import type { ThemeMatches } from '@texivora/theme-import';
import type { ReactNode } from 'react';

const noMatches: ThemeMatches = {};

const createThemeImport = defineMultiStepForm({
  steps: {
    step1: {
      title: 'Choose where the theme comes from',
      fields: {
        address: {
          defaultValue: '',
          label: 'Website address',
          placeholder: 'acme.com',
        },
        /** What someone asks their agent for, in their own words. */
        wish: {
          defaultValue: '',
          label: 'What should it look like?',
          placeholder: 'Like acme.com, but warmer and with rounder corners',
        },
        /** What was read, in words: the file, or a site's address. */
        readFrom: { defaultValue: '' },
      },
      isComplete: ({ readFrom }) => readFrom !== '',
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
}).configure();

/**
 * The answers of a theme import. Only an open dialog writes to it, so the
 * server never does, and each opening starts over with `resetThemeImport`.
 */
export const themeImport = createThemeImport()
  .withForm({
    id: 'theme-import',
    render: function ThemeImportForm(
      { id },
      { onSubmit, children }: { onSubmit: () => void; children: ReactNode },
    ) {
      return (
        <form
          id={id}
          // The dialog lays out the body and footer inside.
          className='contents'
          onSubmit={(event) => {
            event.preventDefault();
            // The dialog is drawn inside the theme's own form.
            event.stopPropagation();
            onSubmit();
          }}
        >
          {children}
        </form>
      );
    },
  })
  .withContext();

export type ThemeImportStep = 'step1' | 'step2';

export function resetThemeImport() {
  themeImport.stepSchema.value.step1.reset();
  themeImport.stepSchema.value.step2.reset();
}
