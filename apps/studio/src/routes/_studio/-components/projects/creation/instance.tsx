import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';
import { projectDefinition } from './definition';
import { ProjectDescription } from './description';
import { ProjectName } from './name';

export function createProjectCreation() {
  const form = projectDefinition
    .configure()()
    .withForm({
      id: 'create-project',
      render: function ProjectForm(
        { id },
        { children, className, ...props }: ComponentProps<'form'>,
      ) {
        return (
          <form {...props} id={id} className={cn('space-y-5', className)}>
            {children}
          </form>
        );
      },
    })
    .withContext();
  const Details = form.createComponent({
    stepData: ['step1', 'step2', 'step3'],
    render: function ProjectDetails(
      { Form },
      { children, ...props }: ComponentProps<'form'>,
    ) {
      return (
        <Form {...props}>
          <ProjectName instance={form} />
          <ProjectDescription instance={form} />
          {children}
        </Form>
      );
    },
  });

  function reset() {
    form.stepSchema.value.step1.reset();
    form.stepSchema.value.step2.reset();
    form.stepSchema.value.step3.reset();
  }

  function start(targetWorkspaceId?: string) {
    reset();

    if (targetWorkspaceId) {
      form.stepSchema.value.step2.update({
        fields: ['fields.workspaceId.defaultValue'],
        updater: targetWorkspaceId,
      });
    }
  }

  return {
    form,
    Details,
    reset,
    start,
  };
}
