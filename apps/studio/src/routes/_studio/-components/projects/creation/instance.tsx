import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';
import { projectDefinition } from './definition';
import { ProjectDescription } from './description';
import { ProjectName } from './name';

export function createProjectCreation() {
  let workspaceId: string | undefined;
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
    stepData: ['step1', 'step2'],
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
    workspaceId = undefined;
    form.stepSchema.value.step1.reset();
    form.stepSchema.value.step2.reset();
  }

  function start(targetWorkspaceId?: string) {
    reset();
    workspaceId = targetWorkspaceId;
  }

  return {
    form,
    Details,
    reset,
    start,
    get workspaceId() {
      return workspaceId;
    },
  };
}
