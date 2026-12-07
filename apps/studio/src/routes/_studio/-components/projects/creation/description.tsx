import { Label } from '@texivora/ui/components/label';
import { Textarea } from '@texivora/ui/components/textarea';
import { projectForm } from './definition';

export const ProjectDescription =
  projectForm.stepSchema.value.step2.createComponent.forField({
    field: 'description',
    render: function ProjectDescription({ defaultValue, onInputChange }) {
      return (
        <div className='space-y-2'>
          <Label htmlFor='project-description'>Description</Label>
          <Textarea
            id='project-description'
            maxLength={1000}
            value={defaultValue}
            onChange={(event) => onInputChange(event.target.value)}
          />
        </div>
      );
    },
  });
