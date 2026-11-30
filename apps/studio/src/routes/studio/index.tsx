import { createFileRoute } from '@tanstack/react-router';

import { createCollection, useLiveQuery } from '@tanstack/react-db';

import { queryCollectionOptions } from '@tanstack/query-db-collection';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useForm } from '@tanstack/react-form';

import { useEffect, useState } from 'react';

import { AppWindow, ArrowUpRight, Plus } from 'lucide-react';

import { applicationInput } from '@management-platform/kernel';

import { createResourceLayout } from './-layout';

import { Button } from '@management-platform/ui/components/button';

import { Badge } from '@management-platform/ui/components/badge';

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@management-platform/ui/components/card';

import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@management-platform/ui/components/empty';

import { Field, FieldError, FieldGroup, FieldLabel } from '@management-platform/ui/components/field';

import { Input } from '@management-platform/ui/components/input';

import { Textarea } from '@management-platform/ui/components/textarea';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@management-platform/ui/components/select';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

import { listApplications, listWorkspaces, saveApplication } from '../../server/functions';

import { SharingPanel } from './index/-components/sharing';

const ApplicationsLayout = createResourceLayout({
  resource: 'applications',
  name: 'ApplicationsPage',
  title: 'Applications',
  description: 'Your applications, connected in one place.',
});

export const Route = createFileRoute('/studio/')({ component: ApplicationsPage });

function ApplicationsPage() {
  const { user } = Route.useRouteContext();
  const { workspace: selectedWorkspace } = Route.useSearch();
  const actorId = user.id;
  const queryClient = useQueryClient();
  const [collection] = useState(() =>
    createCollection(
      queryCollectionOptions({
        queryKey: ['applications', actorId],
        queryFn: () => listApplications(),
        queryClient,
        getKey: (item) => item.id,
        gcTime: 0,
        refetchInterval: 15000,
      }),
    ),
  );
  const live = useLiveQuery((query) => query.from({ application: collection }).orderBy(({ application }) => application.name, 'asc'));
  const workspaceQuery = useQuery({ queryKey: ['workspaces', actorId], queryFn: () => listWorkspaces() });
  const [editingId, setEditingId] = useState<string>();
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState('');
  const [sharing, setSharing] = useState<{ id: string; name: string }>();
  const applications = selectedWorkspace ? live.data.filter((application) => application.workspaceId === selectedWorkspace) : live.data;
  const workspaceName = workspaceQuery.data?.find((workspace) => workspace.id === selectedWorkspace)?.name;
  const form = useForm({
    defaultValues: { workspaceId: '', name: '', description: '', externalUrl: '' },
    validators: { onSubmit: applicationInput.extend({ workspaceId: applicationInput.shape.name }) },
    onSubmit: async ({ value: { workspaceId, ...value } }) => {
      setError('');

      try {
        await saveApplication({ data: { workspaceId, value, ...(editingId ? { id: editingId } : {}) } });
        await collection.utils.refetch();
        setIsOpen(false);
        form.reset();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to save application.');
      }
    },
  });

  useEffect(() => {
    setIsOpen(false);
    setSharing(undefined);
  }, [selectedWorkspace]);

  function openCreate() {
    setEditingId(undefined);
    form.reset();
    form.setFieldValue(
      'workspaceId',
      workspaceQuery.data?.find((workspace) => workspace.id === selectedWorkspace)?.id ?? workspaceQuery.data?.[0]?.id ?? '',
    );
    setError('');
    setIsOpen(true);
  }

  return (
    <ApplicationsLayout
      actions={
        workspaceQuery.data?.length ? (
          <Button onClick={openCreate}>
            <Plus />
            Register application
          </Button>
        ) : undefined
      }
    >
      <div className="mb-4 flex justify-between text-xs text-muted-foreground">
        <span>{selectedWorkspace ? (workspaceName ?? 'Workspace unavailable') : 'All applications'}</span>
        <span>{applications.length} total</span>
      </div>
      {live.isLoading ? (
        <p role="status">Loading applications…</p>
      ) : live.isLoadingError ? (
        <Alert variant="destructive">
          <AlertDescription>
            Unable to load applications.{' '}
            <Button variant="link" onClick={() => void collection.utils.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {applications.map((application) => {
            const canManage = workspaceQuery.data?.some((workspace) => workspace.id === application.workspaceId);

            return (
              <Card role="article" key={application.id}>
                <CardHeader>
                  <div className="mb-4 flex items-center justify-between">
                    <div className="rounded-lg bg-accent p-3 text-primary">
                      <AppWindow />
                    </div>
                    <Badge variant="secondary">{canManage ? 'Managed' : 'Shared with you'}</Badge>
                  </div>
                  <CardTitle>
                    <h2>{application.name}</h2>
                  </CardTitle>
                  <CardDescription>{application.description || 'An application in your workspace.'}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col items-start gap-2">
                  {canManage ? (
                    <Button variant="link" className="px-0" onClick={() => setSharing({ id: application.id, name: application.name })}>
                      Share application
                    </Button>
                  ) : null}
                  {application.externalUrl ? (
                    <Button variant="link" size="sm" className="px-0 text-muted-foreground" asChild>
                      <a href={application.externalUrl} target="_blank" rel="noreferrer">
                        {new URL(application.externalUrl).hostname}
                        <ArrowUpRight />
                      </a>
                    </Button>
                  ) : (
                    <p className="text-xs text-muted-foreground">No external URL</p>
                  )}
                </CardContent>
                <CardFooter className="mt-auto border-t pt-4">
                  {canManage ? (
                    <Button
                      variant="ghost"
                      className="w-full justify-between"
                      onClick={() => {
                        setEditingId(application.id);
                        form.reset();
                        form.setFieldValue('workspaceId', application.workspaceId);
                        form.setFieldValue('name', application.name);
                        form.setFieldValue('description', application.description);
                        form.setFieldValue('externalUrl', application.externalUrl);
                        setError('');
                        setIsOpen(true);
                      }}
                    >
                      Manage application
                      <ArrowUpRight />
                    </Button>
                  ) : (
                    <p className="text-sm text-muted-foreground">Application access only</p>
                  )}
                </CardFooter>
              </Card>
            );
          })}
          {applications.length === 0 ? (
            <Empty className="col-span-full border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <AppWindow />
                </EmptyMedia>
                <EmptyTitle>
                  <h2>Your next project starts here</h2>
                </EmptyTitle>
                <EmptyDescription>
                  {workspaceQuery.data?.length
                    ? 'Register an existing application to bring it into your Studio.'
                    : 'Create a workspace first, or ask an owner to share an application with you.'}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                {workspaceQuery.data?.length ? (
                  <Button onClick={openCreate}>Register application</Button>
                ) : (
                  <Button variant="outline" asChild>
                    <a href="/studio/workspaces">View workspaces</a>
                  </Button>
                )}
              </EmptyContent>
            </Empty>
          ) : null}
        </div>
      )}
      {sharing ? (
        <SharingPanel
          key={sharing.id}
          applicationId={sharing.id}
          name={sharing.name}
          actorId={actorId}
          onClose={() => setSharing(undefined)}
        />
      ) : null}
      {isOpen ? (
        <Card role="region" aria-label="Application details" className="mt-8 max-w-xl">
          <CardHeader>
            <CardTitle>
              <h2>{editingId ? 'Edit application' : 'Register application'}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void form.handleSubmit();
              }}
            >
              <FieldGroup>
                <form.Field name="workspaceId">
                  {(field) => (
                    <Field data-invalid={field.state.meta.errors.length > 0}>
                      <FieldLabel htmlFor="application-workspace">Workspace</FieldLabel>
                      <Select
                        name="workspaceId"
                        required
                        disabled={Boolean(editingId)}
                        value={field.state.value}
                        onValueChange={field.handleChange}
                      >
                        <SelectTrigger id="application-workspace" className="w-full">
                          <SelectValue placeholder="Select a workspace" />
                        </SelectTrigger>
                        <SelectContent>
                          {workspaceQuery.data?.map((workspace) => (
                            <SelectItem key={workspace.id} value={workspace.id}>
                              {workspace.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FieldError errors={field.state.meta.errors} />
                    </Field>
                  )}
                </form.Field>
                <form.Field name="name">
                  {(field) => (
                    <Field data-invalid={field.state.meta.errors.length > 0}>
                      <FieldLabel htmlFor="application-name">Application name</FieldLabel>
                      <Input
                        id="application-name"
                        autoFocus
                        required
                        maxLength={100}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(event) => field.handleChange(event.target.value)}
                        placeholder="e.g. Client website"
                      />
                      <FieldError errors={field.state.meta.errors} />
                    </Field>
                  )}
                </form.Field>
                <form.Field name="externalUrl">
                  {(field) => (
                    <Field data-invalid={field.state.meta.errors.length > 0}>
                      <FieldLabel htmlFor="application-url">External URL</FieldLabel>
                      <Input
                        id="application-url"
                        type="url"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(event) => field.handleChange(event.target.value)}
                        placeholder="https://example.com"
                      />
                      <FieldError errors={field.state.meta.errors} />
                    </Field>
                  )}
                </form.Field>
                <form.Field name="description">
                  {(field) => (
                    <Field data-invalid={field.state.meta.errors.length > 0}>
                      <FieldLabel htmlFor="application-description">Description</FieldLabel>
                      <Textarea
                        id="application-description"
                        maxLength={1000}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(event) => field.handleChange(event.target.value)}
                        placeholder="What is this application for?"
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
                  <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>
                    Cancel
                  </Button>
                  <form.Subscribe selector={(state) => state.isSubmitting}>
                    {(busy) => (
                      <Button type="submit" disabled={busy}>
                        {busy ? 'Saving…' : 'Save application'}
                      </Button>
                    )}
                  </form.Subscribe>
                </div>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
      ) : null}
    </ApplicationsLayout>
  );
}
