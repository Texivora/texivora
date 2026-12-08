import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  useNavigate,
  useRouteContext,
  useSearch,
} from '@tanstack/react-router';
import { projectType } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Card } from '@texivora/ui/components/card';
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
import { ArrowLeft, Plus } from 'lucide-react';
import { createProject, saveWorkspace } from '../../../../../server/functions';
import { useWorkspace } from '../../../-hooks/workspace';
import { projectTypes } from '../../../-utils/project-types';
import { WorkspaceAvatar } from '../../navigation/workspace-avatar';
import { CreationWorkspaceForm } from './workspace-form';
import { CreationWorkspaceInput } from './workspace-input';
import { CreationWorkspaces } from './workspaces';

export default function ProjectCreation() {
  const {
    type,
    creationStep,
    createWorkspace: isCreatingWorkspace,
  } = useSearch({ strict: false });
  const { projectCreation } = useRouteContext({ from: '/_studio' });
  const { form: projectForm, Details: ProjectDetails } = projectCreation;
  const { workspaces, selectedId: currentWorkspaceId } = useWorkspace();
  const workspaceChoice = projectForm.context.useMultiStepFormData(
    (schema) => schema.stepSchema.value.step2.fields.workspaceId.defaultValue,
  );
  const workspaceId = workspaceChoice || currentWorkspaceId;
  const isDetails = !!type && creationStep === 'details' && !!workspaceId;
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

  const workspaceMutation = useMutation({
    mutationFn: saveWorkspace,
    onSuccess: async (workspace) => {
      if (!workspace) {
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      selectWorkspace(workspace.id);
    },
  });
  const isPending = mutation.isPending || workspaceMutation.isPending;

  function selectWorkspace(id: string) {
    projectForm.stepSchema.value.step2.update({
      fields: ['fields.workspaceId.defaultValue'],
      updater: id,
    });
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        creationStep: 'details',
        createWorkspace: undefined,
      }),
    });
  }

  function openWorkspaceCreation() {
    workspaceMutation.reset();
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        creationStep: isDetails ? 'details' : 'workspace',
        createWorkspace: true,
      }),
    });
  }

  function cancelWorkspaceCreation() {
    workspaceMutation.reset();
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({ ...previous, createWorkspace: undefined }),
    });
  }

  function close() {
    if (!isPending) {
      void navigate({
        to: '.',
        resetScroll: false,
        search: (previous) => ({
          ...previous,
          createProject: undefined,
          panel: undefined,
          type: undefined,
          creationStep: undefined,
          createWorkspace: undefined,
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
              aria-label={
                isCreatingWorkspace || isDetails
                  ? 'Back to workspaces'
                  : 'Back to project types'
              }
              disabled={isPending}
              onClick={() => {
                void navigate({
                  to: '.',
                  resetScroll: false,
                  search: (previous) => ({
                    ...previous,
                    createProject: true,
                    panel: undefined,
                    type: isDetails || isCreatingWorkspace ? type : undefined,
                    creationStep: undefined,
                    createWorkspace: undefined,
                  }),
                });
              }}
            >
              <ArrowLeft />
            </Button>
          )}
          <div className='flex min-w-0 flex-wrap items-center gap-2'>
            <ResponsiveDialogTitle>
              {type && !isDetails ? (
                'Choose a workspace'
              ) : type ? (
                <span className='flex flex-wrap items-center gap-2'>
                  Create a
                  <Select
                    value={type}
                    disabled={isPending}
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
                      size='sm'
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
                  <span>in</span>
                </span>
              ) : (
                'What would you like to build?'
              )}
            </ResponsiveDialogTitle>
            {isDetails &&
              (isCreatingWorkspace ? (
                <CreationWorkspaceInput
                  pending={isPending}
                  onCreate={(value) =>
                    workspaceMutation.mutate({ data: { value } })
                  }
                  onCancel={cancelWorkspaceCreation}
                />
              ) : (
                <Select
                  value={workspaceId}
                  disabled={isPending}
                  onValueChange={(value) => {
                    if (value === 'new') {
                      openWorkspaceCreation();
                    } else {
                      selectWorkspace(value);
                    }
                  }}
                >
                  <SelectTrigger
                    size='sm'
                    aria-label='Project workspace'
                    className='h-8 w-52 shrink-0 border-0 bg-transparent shadow-none'
                  >
                    <SelectValue placeholder='Choose a workspace' />
                  </SelectTrigger>
                  <SelectContent>
                    {workspaces.data?.map((workspace) => (
                      <SelectItem
                        key={workspace.id}
                        value={workspace.id}
                        aria-label={workspace.name}
                      >
                        <span aria-hidden='true'>
                          <WorkspaceAvatar
                            name={workspace.name}
                            imageUrl={workspace.imageUrl}
                            className='size-5 rounded-md'
                          />
                        </span>
                        {workspace.name}
                      </SelectItem>
                    ))}
                    <SelectItem value='new'>
                      <Plus className='size-4' />
                      New workspace
                    </SelectItem>
                  </SelectContent>
                </Select>
              ))}
          </div>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          {type && !isDetails ? (
            <CreationWorkspaces
              disabled={isPending}
              onSelect={selectWorkspace}
              onCreate={openWorkspaceCreation}
            >
              {isCreatingWorkspace ? (
                <Card className='gap-4 p-4 sm:col-span-2'>
                  <h3 className='font-medium'>New workspace</h3>
                  <CreationWorkspaceForm
                    pending={isPending}
                    onCreate={(value) =>
                      workspaceMutation.mutate({ data: { value } })
                    }
                  />
                  {workspaceMutation.isError && (
                    <p role='alert'>
                      Could not create the workspace. Please try again.
                    </p>
                  )}
                  <div className='flex flex-wrap justify-end gap-2'>
                    <Button
                      type='button'
                      variant='ghost'
                      disabled={isPending}
                      onClick={cancelWorkspaceCreation}
                    >
                      Cancel workspace
                    </Button>
                    <Button
                      type='submit'
                      form='create-project-workspace'
                      disabled={isPending}
                    >
                      {workspaceMutation.isPending
                        ? 'Creating…'
                        : 'Create workspace'}
                    </Button>
                  </div>
                </Card>
              ) : undefined}
            </CreationWorkspaces>
          ) : type ? (
            <>
              <p className='mb-5 text-sm text-muted-foreground'>
                {projectTypes[type].description}
              </p>
              <ProjectDetails
                onSubmit={(event) => {
                  event.preventDefault();

                  if (
                    !workspaceId ||
                    !projectForm.stepSchema.isStepComplete('step3') ||
                    isPending ||
                    isCreatingWorkspace
                  ) {
                    return;
                  }

                  const fields = projectForm.stepSchema.value.step3.fields;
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
                {workspaceMutation.isError && (
                  <p role='alert'>
                    Could not create the workspace. Please try again.
                  </p>
                )}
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
        {isDetails && (
          <ResponsiveDialogFooter>
            <Button variant='ghost' disabled={isPending} onClick={close}>
              Cancel
            </Button>
            <Button
              type='submit'
              form='create-project'
              disabled={isPending || !workspaceId || !!isCreatingWorkspace}
            >
              {mutation.isPending ? 'Creating…' : 'Create project'}
            </Button>
          </ResponsiveDialogFooter>
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
