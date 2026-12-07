import { defineMultiStepForm } from '@jfdevelops/react-multi-step-form';
import { projectInput } from '@texivora/kernel';

const detailFields = projectInput.pick({ name: true, description: true });

export const projectDefinition = defineMultiStepForm({
  steps: {
    step1: {
      title: 'Choose a project type',
      fields: { type: { defaultValue: '', isRequired: true } },
      isComplete: (value) =>
        projectInput.pick({ type: true }).safeParse(value).success,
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
});

export const projectFields = projectDefinition.configure();
