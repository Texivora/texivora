import { defineMultiStepForm } from '@jfdevelops/react-multi-step-form';
import { projectInput } from '@texivora/kernel';
import { z } from 'zod';

const detailFields = projectInput.pick({ name: true, description: true });

export const projectDefinition = defineMultiStepForm({
  steps: {
    step1: {
      title: 'Choose a starting point',
      fields: { start: { defaultValue: '', isRequired: true } },
      isComplete: (value) =>
        projectInput.pick({ start: true }).safeParse(value).success,
    },
    step2: {
      title: 'Choose a workspace',
      fields: { workspaceId: { defaultValue: '', isRequired: true } },
      isComplete: (value) =>
        z.object({ workspaceId: z.uuid() }).safeParse(value).success,
    },
    step3: {
      title: 'Project details',
      fields: {
        name: { defaultValue: '', isRequired: true },
        description: { defaultValue: '' },
      },
      validateFields: detailFields.parse,
      isComplete: (value) => detailFields.safeParse(value).success,
    },
  },
});

export const projectFields = projectDefinition.configure();
