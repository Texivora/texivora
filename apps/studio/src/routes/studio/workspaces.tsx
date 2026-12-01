import { createFileRoute } from '@tanstack/react-router';

import { useForm } from '@tanstack/react-form';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { Building2, ArrowUpRight, Plus } from 'lucide-react';

import { workspaceInput } from '@management-platform/kernel';

import { createResourceLayout } from './-layout';

import { Button } from '@management-platform/ui/components/button';

import { Badge } from '@management-platform/ui/components/badge';

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@management-platform/ui/components/card';

import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@management-platform/ui/components/empty';

import { Field, FieldError, FieldGroup, FieldLabel, FieldSet } from '@management-platform/ui/components/field';

import { Input } from '@management-platform/ui/components/input';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

import { listWorkspaces, saveWorkspace } from '../../server/functions';

const WorkspacesLayout = createResourceLayout({
  resource: 'workspaces',
  name: 'WorkspacesPage',
  title: 'Workspaces',
  description: 'Organize your applications around the people you work with.',
});

export const Route = createFileRoute('/studio/workspaces')({
  validateSearch: (search: Record<string, unknown>): { editor?: string | undefined } => ({
    editor: typeof search.editor === 'string' && search.editor.length > 0 ? search.editor : undefined,
  }),
  component: WorkspacesPage,
});

function WorkspacesPage() {
  const { user } = Route.useRouteContext();
  const { workspace: selectedWorkspace, editor } = Route.useSearch();
  const navigate = Route.useNavigate();
  const actorId = user.id;
  const queryClient = useQueryClient();
  const queryKey = ['workspaces', actorId];
  const query = useQuery({ queryKey, queryFn: () => listWorkspaces() });
  const editingWorkspace = query.data?.find((workspace) => workspace.id === editor);
  const editingId = editingWorkspace?.id;
  const isOpen = editor === 'new' || Boolean(editingWorkspace);
  const initializedEditor = useRef<string | undefined>(undefined);
  const [error, setError] = useState('');
  const [isHydrated, setIsHydrated] = useState(false);
  const form = useForm({
    defaultValues: { name: editingWorkspace?.name ?? '' },
    validators: { onSubmit: workspaceInput },
    onSubmit: async ({ value }) => {
      setError('');

      try {
        await saveWorkspace({ data: { value, ...(editingId ? { id: editingId } : {}) } });
        await queryClient.invalidateQueries({ queryKey });
        await closeEditor();
        form.reset();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to save workspace.');
      }
    },
  });

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  useLayoutEffect(() => {
    if (!editor) {
      initializedEditor.current = undefined;
      setError('');

      return;
    }

    if (!isOpen || initializedEditor.current === editor) {
      return;
    }

    initializedEditor.current = editor;
    setError('');
    form.reset({ name: editingWorkspace?.name ?? '' });
  }, [editor, isOpen, editingWorkspace, form]);

  async function closeEditor() {
    await navigate({ search: { workspace: selectedWorkspace }, resetScroll: false });
  }

  function openCreate() {
    void navigate({ search: { workspace: selectedWorkspace, editor: 'new' }, resetScroll: false });
  }

  return (
    <WorkspacesLayout
      actions={
        <Button onClick={openCreate}>
          <Plus />
          New workspace
        </Button>
      }
    >
      {query.isPending ? (
        <p role="status">Loading workspaces…</p>
      ) : query.isError ? (
        <Alert variant="destructive">
          <AlertDescription>
            Unable to load workspaces.{' '}
            <Button variant="link" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {query.data.map((workspace) => (
            <Card role="article" key={workspace.id}>
              <CardHeader>
                <div className="mb-4 flex items-center justify-between">
                  <div className="rounded-lg bg-accent p-3 text-primary">
                    <Building2 />
                  </div>
                  <Badge variant="secondary">Owner</Badge>
                </div>
                <CardTitle>
                  <h2>{workspace.name}</h2>
                </CardTitle>
                <CardDescription>Your workspace for applications and client collaboration.</CardDescription>
              </CardHeader>
              <CardFooter className="border-t pt-4">
                <Button
                  variant="ghost"
                  className="w-full justify-between"
                  onClick={() => {
                    void navigate({ search: { workspace: selectedWorkspace, editor: workspace.id }, resetScroll: false });
                  }}
                >
                  Edit workspace
                  <ArrowUpRight />
                </Button>
              </CardFooter>
            </Card>
          ))}
          {query.data.length === 0 ? (
            <Empty className="col-span-full border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Building2 />
                </EmptyMedia>
                <EmptyTitle>
                  <h2>Start with a workspace</h2>
                </EmptyTitle>
                <EmptyDescription>Create a home for your applications and client projects.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button onClick={openCreate}>Create workspace</Button>
              </EmptyContent>
            </Empty>
          ) : null}
        </div>
      )}
      {isOpen ? (
        <Card role="region" aria-label={editingId ? 'Edit workspace' : 'Create workspace'} className="mt-8 max-w-xl">
          <CardHeader>
            <CardTitle>
              <h2>{editingId ? 'Edit workspace' : 'New workspace'}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void form.handleSubmit();
              }}
            >
              <FieldSet disabled={!isHydrated}>
                <FieldGroup>
                  <form.Field name="name">
                    {(field) => (
                      <Field data-invalid={field.state.meta.errors.length > 0}>
                        <FieldLabel htmlFor="workspace-name">Workspace name</FieldLabel>
                        <Input
                          id="workspace-name"
                          autoFocus
                          required
                          maxLength={100}
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) => field.handleChange(event.target.value)}
                          placeholder="e.g. jfdevelops"
                        />
                        <FieldError errors={field.state.meta.errors} />
                      </Field>
                    )}
                  </form.Field>
                  {error ? (
                    <Alert variant="destructive">
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  ) : null}
                  <div className="flex justify-end gap-3">
                    <Button variant="outline" type="button" onClick={() => void closeEditor()}>
                      Cancel
                    </Button>
                    <form.Subscribe selector={(state) => state.isSubmitting}>
                      {(busy) => (
                        <Button disabled={busy} type="submit">
                          {busy ? 'Saving…' : 'Save workspace'}
                        </Button>
                      )}
                    </form.Subscribe>
                  </div>
                </FieldGroup>
              </FieldSet>
            </form>
          </CardContent>
        </Card>
      ) : null}
    </WorkspacesLayout>
  );
}
