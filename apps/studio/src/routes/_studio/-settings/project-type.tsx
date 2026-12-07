import { useNavigate, useSearch } from '@tanstack/react-router';
import { projectType } from '@texivora/kernel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import type { listProjects } from '../../../server/functions';
import { projectTypes } from '../-utils/project-types';
import { ProjectTypeChange } from '../projects/-components/type-change';

export function ProjectSettingsType({
  project,
}: {
  project: Awaited<ReturnType<typeof listProjects>>[number];
}) {
  const { confirmType } = useSearch({ strict: false });
  const navigate = useNavigate();

  return (
    <section className='space-y-4' aria-labelledby='project-profile-title'>
      <div>
        <h3 id='project-profile-title' className='text-sm font-semibold'>
          Project type
        </h3>
        <p className='mt-1 text-sm text-muted-foreground'>
          Change the tools available to this project. Your data and sharing stay
          intact.
        </p>
      </div>
      <Select
        value={project.type}
        onValueChange={(value) => {
          const next = projectType.parse(value);

          if (next !== project.type) {
            void navigate({
              to: '.',
              search: (previous) => ({ ...previous, confirmType: next }),
            });
          }
        }}
      >
        <SelectTrigger
          id='settings-project-type'
          aria-label='Project type'
          className='w-56'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {projectType.options.map((value) => {
            const Icon = projectTypes[value].icon;

            return (
              <SelectItem key={value} value={value}>
                <Icon className='size-4' />
                {projectTypes[value].label}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
      {confirmType && confirmType !== project.type && (
        <ProjectTypeChange
          key={`${project.id}:${confirmType}`}
          project={project}
          target={confirmType}
          focusTarget='settings-project-type'
        />
      )}
    </section>
  );
}
