import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import { projectFields } from './definition';

export const ProjectName = projectFields.createComponent.forField({
  step: 'step3',
  field: 'name',
  render: function ProjectName({ defaultValue, onInputChange }) {
    return (
      <div className='space-y-2'>
        <Label htmlFor='project-name'>Project name</Label>
        <Input
          id='project-name'
          required
          maxLength={100}
          value={defaultValue}
          onChange={(event) => onInputChange(event.target.value)}
          autoFocus
        />
      </div>
    );
  },
});
