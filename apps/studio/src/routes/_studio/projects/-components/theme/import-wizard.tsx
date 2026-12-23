import { suggestMatches } from '@texivora/theme-import';
import {
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { useRef, useState } from 'react';
import { useThemeFormContext } from './editor';
import { createThemeImport, type ThemeSource } from './import-form';
import { ThemeImportMatch } from './import-match';
import { ThemeImportSource } from './import-source';

/**
 * The two steps of an import, inside its dialog: where the theme comes from,
 * then what it replaces.
 */
export function ThemeImportWizard({ onClose }: { onClose: () => void }) {
  const { form: themeForm } = useThemeFormContext();
  const [form] = useState(createThemeImport);
  // What was read. Having it is what finishes the first step.
  const [source, setSource] = useState<ThemeSource>();
  const title = useRef<HTMLHeadingElement>(null);
  const { step1, step2 } = form.stepSchema.value;

  /** Opens the second step, with a suggestion for each token. */
  function showMatches(next: ThemeSource) {
    form.stepSchema.value.step2.reset();
    form.stepSchema.value.step2.update({
      fields: ['fields.matches.defaultValue'],
      // Which tokens have a match differs from one import to the next.
      strict: false,
      updater: suggestMatches(themeForm.state.values, next.imported),
    });
    // A website names plenty that is not part of its design.
    form.stepSchema.value.step2.update({
      fields: ['fields.addRest.defaultValue'],
      updater: next.site === undefined,
    });
    setSource(next);
    title.current?.focus();
  }

  /** Returns to the first step, which keeps the address that was typed. */
  function showSource() {
    setSource(undefined);
    title.current?.focus();
  }

  return (
    <>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle
          ref={title}
          tabIndex={-1}
          className='outline-none'
        >
          Import theme
        </ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          {source
            ? `Step 2 of 2: ${step2.title} from ${source.site ?? 'the file'}.`
            : `Step 1 of 2: ${step1.title}.`}
          {source &&
            source.imported.colors.length > 0 &&
            !source.imported.hasDark &&
            ` The ${source.site ? 'site' : 'file'} has no dark version, so your dark colors stay.`}
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      {source ? (
        <ThemeImportMatch
          form={form}
          imported={source.imported}
          onBack={showSource}
          onClose={onClose}
        />
      ) : (
        <ThemeImportSource form={form} onRead={showMatches} />
      )}
    </>
  );
}
