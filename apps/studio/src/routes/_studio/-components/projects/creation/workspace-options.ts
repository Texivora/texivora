import { formOptions } from '@tanstack/react-form';
import { workspaceInput } from '@texivora/kernel';

export const workspaceFormOptions = formOptions({
  defaultValues: { name: '' },
  validators: { onSubmit: workspaceInput },
});
