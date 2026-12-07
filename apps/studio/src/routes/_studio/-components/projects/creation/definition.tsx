import { defineMultiStepForm } from '@jfdevelops/react-multi-step-form';
import { projectInput, projectType } from '@texivora/kernel';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';
import { z } from 'zod';

const typeFields = z.object({ type: projectType });
const detailFields = projectInput.pick({ name: true, description: true });

// Imported only by the client-only creation dialog. Each dialog resets its draft.
export const projectForm = defineMultiStepForm({
  steps: {
    step1: {
      title: 'Choose a project type',
      fields: { type: { defaultValue: '' } },
      validateFields: typeFields.parse,
      isComplete: (value) => typeFields.safeParse(value).success,
    },
    step2: {
      title: 'Project details',
      fields: {
        name: { defaultValue: '', isRequired: true },
        description: { defaultValue: '' },
      },
      validateFields: detailFields.parse,
      isComplete: (value) => detailFields.safeParse(value).success,
    },
  },
})
  .configure()()
  .withForm({
    id: 'create-project',
    render: function ProjectForm({ id }, props: ComponentProps<'form'>) {
      return (
        <form {...props} id={id} className={cn('space-y-5', props.className)} />
      );
    },
  })
  .withContext();

export function resetProjectDraft() {
  projectForm.stepSchema.value.step1.reset();
  projectForm.stepSchema.value.step2.reset();
}
