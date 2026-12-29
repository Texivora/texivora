import { useForm } from '@tanstack/react-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import {
  actionNeeds,
  type GrantableAction,
  grantableAction,
} from '@texivora/kernel';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from '@texivora/ui/components/responsive-dialog';
import { Spinner } from '@texivora/ui/components/spinner';
import { Switch } from '@texivora/ui/components/switch';
import type { ReactNode } from 'react';
import { z } from 'zod';
import {
  createWorkspaceRole,
  updateWorkspaceRole,
} from '../../../../server/functions';
import { useSettingsNavigate } from '../../-settings/mask';
import { useSettingsWorkspace } from '../../-settings/use-settings';
import {
  roleActions,
  type WorkspaceRole,
  workspaceRolesQueryOptions,
} from '../../applications/-components/roles';

const formInput = z.object({
  name: z.string().trim().min(1, 'Give the role a name.').max(60),
  actions: z.array(grantableAction),
  allowsNew: z.boolean(),
});
type RoleForm = z.input<typeof formInput>;

/**
 * The role as it is stored: what it starts with also decides about actions
 * that Texivora adds later, and its rules are where it differs from that.
 */
function toRole({ name, actions, allowsNew }: RoleForm) {
  return {
    name: name.trim(),
    startsWith: allowsNew ? ('everything' as const) : ('nothing' as const),
    rules: grantableAction.options
      .filter((action) => actions.includes(action) !== allowsNew)
      .map((action) => ({ action, allows: !allowsNew })),
  };
}

/** Adds an action, and the one it needs. */
function withAction(actions: GrantableAction[], action: GrantableAction) {
  const needed = actionNeeds[action];

  return [...new Set([...actions, action, ...(needed ? [needed] : [])])];
}

/** Takes away an action, and those that need it. */
function without(actions: GrantableAction[], action: GrantableAction) {
  return actions.filter(
    (other) => other !== action && actionNeeds[other] !== action,
  );
}

function RoleSwitch({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Field orientation='horizontal' className='p-3'>
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <FieldDescription>{description}</FieldDescription>
      </FieldContent>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </Field>
  );
}

function RoleFields({
  role,
  onSaved,
}: {
  role?: WorkspaceRole | undefined;
  onSaved: () => void;
}) {
  const workspace = useSettingsWorkspace();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: async (value: RoleForm) => {
      const data = { workspaceId: workspace.id, role: toRole(value) };

      if (role) {
        await updateWorkspaceRole({ data: { ...data, roleId: role.id } });
      } else {
        await createWorkspaceRole({ data });
      }
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: workspaceRolesQueryOptions(workspace.id).queryKey,
        }),
        // Both show the names of roles.
        queryClient.invalidateQueries({ queryKey: ['workspace-members'] }),
        queryClient.invalidateQueries({ queryKey: ['application-access'] }),
      ]);
      onSaved();
    },
  });
  const defaultValues: RoleForm = {
    name: role?.name ?? '',
    actions: role?.actions ?? [],
    allowsNew: role?.startsWith === 'everything',
  };
  const form = useForm({
    defaultValues,
    validators: { onSubmit: formInput },
    onSubmit: ({ value }) => save.mutateAsync(value).catch(() => undefined),
  });

  return (
    <>
      <ResponsiveDialogBody>
        <form
          id='role-form'
          className='space-y-4'
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name='name'>
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0}>
                <FieldLabel htmlFor='role-name'>Name</FieldLabel>
                <Input
                  id='role-name'
                  maxLength={60}
                  placeholder='e.g. Client'
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <form.Field name='actions'>
            {(field) => {
              function change(action: GrantableAction, allows: boolean) {
                field.handleChange((actions) =>
                  allows
                    ? withAction(actions, action)
                    : without(actions, action),
                );
              }

              return (
                <fieldset>
                  <legend className='mb-2 text-sm font-medium'>
                    Can do in a project
                  </legend>
                  <div className='divide-y rounded-lg border'>
                    {Object.entries(roleActions).map(([name, texts]) => {
                      const action = grantableAction.parse(name);

                      return (
                        <RoleSwitch
                          key={action}
                          id={`role-${action}`}
                          checked={field.state.value.includes(action)}
                          onChange={(allows) => change(action, allows)}
                          {...texts}
                        />
                      );
                    })}
                  </div>
                </fieldset>
              );
            }}
          </form.Field>
          <form.Field name='allowsNew'>
            {(field) => (
              <div className='rounded-lg border'>
                <RoleSwitch
                  id='role-allows-new'
                  label='Allow what comes later'
                  description='When Texivora adds something new to do, people with this role can do it right away.'
                  checked={field.state.value}
                  onChange={field.handleChange}
                />
              </div>
            )}
          </form.Field>
          {save.isError && (
            <Alert variant='destructive'>
              <AlertDescription>{save.error.message}</AlertDescription>
            </Alert>
          )}
        </form>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <ResponsiveDialogClose asChild>
          <Button variant='outline'>Cancel</Button>
        </ResponsiveDialogClose>
        <Button type='submit' form='role-form' disabled={save.isPending}>
          {save.isPending && <Spinner />}
          {role ? 'Save role' : 'Create role'}
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}

/** Makes a role for the workspace, or changes `role`. */
export function RoleDialog({
  role,
  children,
}: {
  role?: WorkspaceRole;
  /** The button that opens it. */
  children: ReactNode;
}) {
  const id = role?.id ?? 'new';
  const open = useLocation({
    select: ({ search }) => search.role === id,
  });
  const navigate = useSettingsNavigate();

  function setOpen(next: boolean) {
    void navigate({ role: next ? id : undefined });
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={setOpen}>
      <ResponsiveDialogTrigger asChild>{children}</ResponsiveDialogTrigger>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {role ? `Edit ${role.name}` : 'New role'}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {role
              ? 'A change counts at once for everyone with this role.'
              : 'Everyone with a role can open the project and look around.'}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <RoleFields role={role} onSaved={() => setOpen(false)} />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
