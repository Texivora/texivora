import { useSearch } from '@tanstack/react-router';
import {
  type ImportedTheme,
  suggestMatches,
  type ThemeMatches,
} from '@texivora/theme-import';
import { readProposal } from '@texivora/theme-import/proposal';
import {
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { useRef, useState } from 'react';
import { useThemeFormContext } from '../editor';
import { ThemeAgentSource } from './agent-source';
import { type ThemeImportStep, themeImport } from './form';
import { ThemeMatchStep } from './match-step';
import { ThemeProposal } from './proposal';
import { ThemeSourceStep } from './source-step';

const { useCurrentStepData, useMultiStepFormData, useProgress } =
  themeImport.context;

/**
 * The two steps of an import, inside its dialog: where the theme comes from,
 * then what it replaces. The address of an agent's proposal starts at the
 * second. The form keeps the answers, and this keeps what was read and which
 * step is shown.
 */
export function ThemeImportWizard({ onClose }: { onClose: () => void }) {
  const { form: themeForm } = useThemeFormContext();
  const linked = useSearch({
    strict: false,
    select: (search) => search.proposal,
  });
  // Kept, because closing takes it out of the address while this still shows.
  const [proposal, setProposal] = useState(linked);
  const [asking, setAsking] = useState(false);
  // The last proposal the agent answered with, so only a newer one opens.
  const [answered, setAnswered] = useState<string>();
  const [step, setStep] = useState<ThemeImportStep>('step1');
  const [imported, setImported] = useState<ImportedTheme>();
  const heading = useRef<HTMLHeadingElement>(null);
  const { data } = useCurrentStepData({
    targetStep: step,
    isDataGuaranteed: true,
  });
  const { ProgressText } = useProgress({
    targetStep: step,
    progressTextTransformer: ({ targetStep, totalSteps }) =>
      `Step ${targetStep.replace('step', '')} of ${totalSteps}`,
  });
  const readFrom = useMultiStepFormData(
    ({ stepSchema }) => stepSchema.value.step1.fields.readFrom.defaultValue,
  );

  function show(next: ThemeImportStep) {
    setStep(next);
    heading.current?.focus();
  }

  function ask(next: boolean) {
    setAsking(next);
    heading.current?.focus();
  }

  function openAnswer(id: string) {
    setAnswered(id);
    setProposal(id);
  }

  function goBack() {
    setProposal(undefined);
    show('step1');
  }

  /** Answers the first step, and starts the second with these matches. */
  function showMatches(
    theme: ImportedTheme,
    {
      from,
      addRest,
      matches,
    }: { from: string; addRest: boolean; matches: ThemeMatches },
  ) {
    const { step1, step2 } = themeImport.stepSchema.value;

    step1.update({
      fields: ['fields.readFrom.defaultValue'],
      updater: from,
    });
    step2.reset();
    step2.update({
      fields: ['fields.matches.defaultValue'],
      // Which tokens have a match differs from one import to the next.
      strict: false,
      updater: matches,
    });
    step2.update({
      fields: ['fields.addRest.defaultValue'],
      updater: addRest,
    });
    setImported(theme);

    if (themeImport.stepSchema.isStepComplete('step1')) {
      show('step2');
    }
  }

  function renderStep() {
    // Only an address someone opened leaves nothing to go back to.
    const back = proposal && !asking ? undefined : goBack;

    if (step === 'step2' && imported) {
      return (
        <ThemeMatchStep imported={imported} onBack={back} onApply={onClose} />
      );
    }

    if (proposal) {
      return (
        <ThemeProposal
          id={proposal}
          onBack={back}
          onRead={(read, agent) => {
            const { imported: theme, matches } = readProposal(
              themeForm.state.values,
              read,
            );
            showMatches(theme, { from: agent, addRest: true, matches });
          }}
        />
      );
    }

    if (asking) {
      return (
        <ThemeAgentSource
          answered={answered}
          onBack={() => ask(false)}
          onPropose={openAnswer}
        />
      );
    }

    return (
      <ThemeSourceStep
        onAskAgent={() => ask(true)}
        onRead={(theme, site) =>
          showMatches(theme, {
            from: site ?? 'the file',
            // A website names plenty that is not part of its design.
            addRest: site === undefined,
            matches: suggestMatches(themeForm.state.values, theme),
          })
        }
      />
    );
  }

  return (
    <>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle
          ref={heading}
          tabIndex={-1}
          className='outline-none'
        >
          Import theme
        </ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          <ProgressText />: {data.title}
          {step === 'step2' && ` from ${readFrom}`}.
          {step === 'step2' &&
            imported &&
            imported.colors.length > 0 &&
            !imported.hasDark &&
            ' It has no dark version, so your dark colors stay.'}
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      {renderStep()}
    </>
  );
}
