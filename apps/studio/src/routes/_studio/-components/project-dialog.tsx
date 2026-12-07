import { defineMultiStepForm } from '@jfdevelops/react-multi-step-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { projectType } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Textarea } from '@texivora/ui/components/textarea';
import { useEffect, useState } from 'react';
import { createProject } from '../../../server/functions';
import { projectTypes } from '../-utils/project-types';

function createForm() {
  const form = defineMultiStepForm({
    steps: {
      step1: {
        title: 'Choose a project type',
        fields: { type: { defaultValue: '' } },
        isComplete: ({ type }) => projectType.safeParse(type).success,
      },
      step2: {
        title: 'Project details',
        fields: {
          name: { defaultValue: '', isRequired: true },
          description: { defaultValue: '' },
        },
        isComplete: ({ name, description }) =>
          name.trim().length > 0 &&
          name.trim().length <= 100 &&
          description.trim().length <= 1000,
      },
    },
  })
    .configure()()
    .withContext();
  const Name = form.stepSchema.value.step2.createComponent.forField({
    field: 'name',
    render: function Name({ defaultValue, onInputChange }) {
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
  const Description = form.stepSchema.value.step2.createComponent.forField({
    field: 'description',
    render: function Description({ defaultValue, onInputChange }) {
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

  function Details() {
    return (
      <div className='space-y-5'>
        <Name />
        <Description />
      </div>
    );
  }

  return { form, Details };
}

export function ProjectDialog({ workspaceId }: { workspaceId: string }) {
  const { panel } = useSearch({ strict: false });

  if (panel !== 'create-project') {
    return null;
  }

  return <ProjectCreation key={workspaceId} workspaceId={workspaceId} />;
}

function ProjectCreation({ workspaceId }: { workspaceId: string }) {
  const [{ form, Details }] = useState(createForm);
  const { type } = useSearch({ strict: false });

  useEffect(() => {
    form.stepSchema.value.step1.update({
      fields: ['fields.type.defaultValue'],
      updater: type ?? '',
    });
  }, [form, type]);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: createProject,
    onSuccess: async (project) => {
      await queryClient.invalidateQueries({ queryKey: ['applications'] });
      await navigate({
        to: '/projects/$projectId',
        params: { projectId: project.id },
        search: {},
      });
    },
  });

  function close() {
    void navigate({ to: '.', search: {} });
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) {
          close();
        }
      }}
    >
      <ResponsiveDialogContent aria-describedby={undefined}>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {type ? (
              <span className='flex items-center gap-2'>
                Create a{' '}
                <Select
                  value={type}
                  disabled={mutation.isPending}
                  onValueChange={(value) => {
                    void navigate({
                      to: '.',
                      search: {
                        panel: 'create-project',
                        type: projectType.parse(value),
                      },
                    });
                  }}
                >
                  <SelectTrigger aria-label='Project type' className='w-auto'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {projectType.options.map((value) => (
                      <SelectItem key={value} value={value}>
                        {projectTypes[value].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </span>
            ) : (
              'What would you like to build?'
            )}
          </ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          {type ? (
            <form
              id='create-project'
              className='space-y-6'
              onSubmit={(event) => {
                event.preventDefault();

                if (
                  !form.stepSchema.isStepComplete('step1') ||
                  !form.stepSchema.isStepComplete('step2') ||
                  mutation.isPending
                ) {
                  return;
                }

                const fields = form.stepSchema.value.step2.fields;
                mutation.mutate({
                  data: {
                    workspaceId,
                    value: {
                      type,
                      name: fields.name.defaultValue,
                      description: fields.description.defaultValue,
                    },
                  },
                });
              }}
            >
              <p className='text-sm text-muted-foreground'>
                {projectTypes[type].description} This creates a project
                workspace. Its building tools will arrive in subsequent slices.
              </p>
              <Details />
              {mutation.isError && (
                <p role='alert'>
                  Could not create the project. Your draft is preserved; please
                  try again.
                </p>
              )}
            </form>
          ) : (
            <div className='grid gap-3 sm:grid-cols-2'>
              {projectType.options.map((value) => {
                const definition = projectTypes[value];

                return (
                  <Button
                    key={value}
                    variant='outline'
                    className='h-auto items-start justify-start whitespace-normal p-4 text-left'
                    onClick={() => {
                      void navigate({
                        to: '.',
                        search: { panel: 'create-project', type: value },
                      });
                    }}
                  >
                    <definition.icon className='mt-1 size-5 shrink-0' />
                    <span>
                      <span className='block font-medium'>
                        {definition.label}
                      </span>
                      <span className='mt-1 block text-xs font-normal text-muted-foreground'>
                        {definition.description}
                      </span>
                    </span>
                  </Button>
                );
              })}
            </div>
          )}
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button variant='ghost' disabled={mutation.isPending} onClick={close}>
            Cancel
          </Button>
          {type && (
            <>
              <Button
                variant='outline'
                disabled={mutation.isPending}
                onClick={() => {
                  void navigate({
                    to: '.',
                    search: { panel: 'create-project' },
                  });
                }}
              >
                Back
              </Button>
              <Button
                type='submit'
                form='create-project'
                disabled={mutation.isPending}
              >
                {mutation.isPending ? 'Creating…' : 'Create project'}
              </Button>
            </>
          )}
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
