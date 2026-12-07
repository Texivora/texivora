import type { ComponentProps } from 'react';
import { projectForm } from './definition';
import { ProjectDescription } from './description';
import { ProjectName } from './name';

export const ProjectDetails = projectForm.createComponent({
  stepData: ['step1', 'step2'],
  render: function ProjectDetails({ Form }, props: ComponentProps<'form'>) {
    return (
      <Form {...props}>
        <ProjectName />
        <ProjectDescription />
        {props.children}
      </Form>
    );
  },
});
