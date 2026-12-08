import { useNavigate, useSearch } from '@tanstack/react-router';
import { projectType } from '@texivora/kernel';
import {
  FieldContent,
  FieldDescription,
  FieldLabel,
} from '@texivora/ui/components/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import {
  SettingsGroup,
  SettingsRow,
  SettingsSection,
  SettingsTitle,
} from '@texivora/ui/components/settings';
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
    <SettingsSection aria-labelledby='project-profile-title'>
      <SettingsTitle id='project-profile-title'>Project type</SettingsTitle>
      <SettingsGroup>
        <SettingsRow>
          <FieldContent>
            <FieldLabel htmlFor='settings-project-type'>
              Project type
            </FieldLabel>
            <FieldDescription>
              Change the tools available to this project. Your data and sharing
              stay intact.
            </FieldDescription>
          </FieldContent>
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
              className='w-full'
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
        </SettingsRow>
      </SettingsGroup>
      {confirmType && confirmType !== project.type && (
        <ProjectTypeChange
          key={`${project.id}:${confirmType}`}
          project={project}
          target={confirmType}
          focusTarget='settings-project-type'
        />
      )}
    </SettingsSection>
  );
}
