import { getRouteApi, useNavigate } from '@tanstack/react-router';
import {
  type ImportedTheme,
  suggestMatches,
  type ThemeMatches,
  withFonts,
} from '@texivora/theme-import';
import {
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { useRef, useState } from 'react';
import { useProjectFonts } from '../../../-utils/fonts';
import { useThemeFormContext } from '../editor';
import { ThemeAgentSource } from './agent-source';
import { type ThemeImportStep, themeImport } from './form';
import { ThemeMatchStep } from './match-step';
import { ThemeSourceStep } from './source-step';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const { useCurrentStepData, useMultiStepFormData, useProgress } =
  themeImport.context;

/**
 * The two steps of an import, inside its dialog: where the theme comes from,
 * then what it replaces. The form keeps the answers, and this keeps what was
 * read and which step is shown. What an agent proposes opens in its own review.
 */
export function ThemeImportWizard({ onClose }: { onClose: () => void }) {
  const { form: themeForm } = useThemeFormContext();
  const navigate = useNavigate();
  const { projectId } = projectRoute.useParams();
  const fonts = useProjectFonts(projectId);
  const [asking, setAsking] = useState(false);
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

  function review(proposal: string) {
    onClose();
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({ ...previous, proposal }),
    });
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
    if (step === 'step2' && imported) {
      return (
        <ThemeMatchStep
          imported={imported}
          onBack={() => show('step1')}
          onApply={onClose}
        />
      );
    }

    if (asking) {
      return <ThemeAgentSource onBack={() => ask(false)} onPropose={review} />;
    }

    return (
      <ThemeSourceStep
        onAskAgent={() => ask(true)}
        onRead={(read, site) => {
          const theme = withFonts(
            read,
            fonts
              .filter(({ isOffered }) => isOffered)
              .map(({ family }) => family),
          );
          showMatches(theme, {
            from: site ?? 'the file',
            // A website names plenty that is not part of its design.
            addRest: site === undefined,
            matches: suggestMatches(themeForm.state.values, theme),
          });
        }}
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
