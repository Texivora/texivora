import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  useNavigate,
  useRouteContext,
  useSearch,
} from '@tanstack/react-router';
import { projectType } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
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
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { createProject } from '../../../../../server/functions';
import { useWorkspace } from '../../../-hooks/workspace';
import { projectTypes } from '../../../-utils/project-types';

export default function ProjectCreation() {
  const { type } = useSearch({ strict: false });
  const { projectCreation } = useRouteContext({ from: '/_studio' });
  const { form: projectForm, Details: ProjectDetails } = projectCreation;
  const { workspaces, selectedId: currentWorkspaceId } = useWorkspace();
  const [workspaceChoice, setWorkspaceChoice] = useState(
    projectCreation.workspaceId ?? '',
  );
  const workspaceId = workspaceChoice || currentWorkspaceId;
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
    if (!mutation.isPending) {
      void navigate({
        to: '.',
        resetScroll: false,
        search: (previous) => ({
          ...previous,
          createProject: undefined,
          panel: undefined,
          type: undefined,
        }),
      });
    }
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
    >
      <ResponsiveDialogContent aria-describedby={undefined}>
        <ResponsiveDialogHeader className='flex-row items-center gap-2 space-y-0 text-left'>
          {type && (
            <Button
              variant='ghost'
              size='icon-sm'
              aria-label='Back to project types'
              disabled={mutation.isPending}
              onClick={() => {
                void navigate({
                  to: '.',
                  resetScroll: false,
                  search: (previous) => ({
                    ...previous,
                    createProject: true,
                    panel: undefined,
                    type: undefined,
                  }),
                });
              }}
            >
              <ArrowLeft />
            </Button>
          )}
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
                      resetScroll: false,
                      search: (previous) => ({
                        ...previous,
                        createProject: true,
                        panel: undefined,
                        type: projectType.parse(value),
                      }),
                    });
                  }}
                >
                  <SelectTrigger
                    aria-label='Project type'
                    className='h-8 w-auto border-0 bg-transparent shadow-none'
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
              </span>
            ) : (
              'What would you like to build?'
            )}
          </ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          {type ? (
            <>
              <p className='mb-5 text-sm text-muted-foreground'>
                {projectTypes[type].description}
              </p>
              {!currentWorkspaceId && (
                <div className='mb-5 space-y-2'>
                  <Label htmlFor='creation-workspace'>Workspace</Label>
                  <Select
                    value={workspaceChoice}
                    onValueChange={setWorkspaceChoice}
                    disabled={mutation.isPending}
                  >
                    <SelectTrigger
                      id='creation-workspace'
                      aria-label='Project workspace'
                    >
                      <SelectValue placeholder='Choose a workspace' />
                    </SelectTrigger>
                    <SelectContent>
                      {workspaces.data?.map((workspace) => (
                        <SelectItem key={workspace.id} value={workspace.id}>
                          {workspace.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {workspaces.data?.length === 0 && (
                    <p className='text-sm text-muted-foreground'>
                      Create a workspace before creating a project.
                    </p>
                  )}
                </div>
              )}
              <ProjectDetails
                onSubmit={(event) => {
                  event.preventDefault();

                  if (
                    !workspaceId ||
                    !projectForm.stepSchema.isStepComplete('step2') ||
                    mutation.isPending
                  ) {
                    return;
                  }

                  const fields = projectForm.stepSchema.value.step2.fields;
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
                {mutation.isError && (
                  <p role='alert'>
                    Could not create the project. Please try again.
                  </p>
                )}
              </ProjectDetails>
            </>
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
                        resetScroll: false,
                        search: (previous) => ({
                          ...previous,
                          createProject: true,
                          panel: undefined,
                          type: value,
                        }),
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
        {type && (
          <ResponsiveDialogFooter>
            <Button
              variant='ghost'
              disabled={mutation.isPending}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              type='submit'
              form='create-project'
              disabled={mutation.isPending || !workspaceId}
            >
              {mutation.isPending ? 'Creating…' : 'Create project'}
            </Button>
          </ResponsiveDialogFooter>
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
