import { useForm } from '@tanstack/react-form';
import { usePlugin } from '@texivora/plugin-sdk-react';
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
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { Switch } from '@texivora/ui/components/switch';
import { type ReactNode, useId, useState } from 'react';
import type { z } from 'zod';
import { permissions, type Role, roleDraft } from './index';
import { allows } from './roles';
import { reasonOf, useActions, useRolesChange } from './use-roles';

type RoleDraft = z.input<typeof roleDraft>;

function RoleSwitch({
  label,
  description,
  isOn,
  onChange,
}: {
  label: string;
  description?: string;
  isOn: boolean;
  onChange: () => void;
}) {
  const id = useId();

  return (
    <Field orientation='horizontal' className='p-3'>
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {description && <FieldDescription>{description}</FieldDescription>}
      </FieldContent>
      <Switch id={id} checked={isOn} onCheckedChange={onChange} />
    </Field>
  );
}

type RoleAccess = Pick<RoleDraft, 'startsWith' | 'except'>;

/** Everything that the role can or can't do, by the plugin that offers it. */
function AccessSwitches({
  value,
  onChange,
}: {
  value: RoleAccess;
  onChange: (value: RoleAccess) => void;
}) {
  const { data: actions } = useActions();

  if (!actions) {
    return <Skeleton className='h-72 w-full' />;
  }

  const { startsWith, except } = value;
  const names = actions.map(({ name }) => name);

  function toggle(name: string) {
    onChange({
      startsWith,
      except: except.includes(name)
        ? except.filter((other) => other !== name)
        : [...except, name],
    });
  }

  /** Starts with the other one, and still allows the same as before. */
  function turnAround() {
    onChange({
      startsWith: startsWith === 'everything' ? 'nothing' : 'everything',
      except: names.filter((name) => !except.includes(name)),
    });
  }

  return (
    <>
      {[...new Set(actions.map(({ plugin }) => plugin))].map((plugin) => (
        <fieldset key={plugin}>
          <legend className='mb-2 text-sm font-medium'>{plugin}</legend>
          <div className='divide-y rounded-lg border'>
            {actions
              .filter((action) => action.plugin === plugin)
              .map(({ name, label }) => (
                <RoleSwitch
                  key={name}
                  label={label}
                  isOn={allows(value, name)}
                  onChange={() => toggle(name)}
                />
              ))}
          </div>
        </fieldset>
      ))}
      <div className='rounded-lg border'>
        <RoleSwitch
          label='Allow what comes later'
          description='When there is something new to do, people with this role can do it right away.'
          isOn={startsWith === 'everything'}
          onChange={turnAround}
        />
      </div>
    </>
  );
}

function RoleForm({
  workspaceId,
  role,
  onSaved,
}: {
  workspaceId: string;
  role?: Role | undefined;
  onSaved: () => void;
}) {
  const formId = useId();
  const { action } = usePlugin(permissions);
  const save = useRolesChange(workspaceId, (draft: RoleDraft) =>
    action('saveRole', { ...draft, ...(role && { id: role.id }) }),
  );
  const defaultValues: RoleDraft = {
    name: role?.name ?? '',
    startsWith: role?.startsWith ?? 'nothing',
    except: role?.except ?? [],
  };
  const form = useForm({
    defaultValues,
    validators: { onSubmit: roleDraft },
    onSubmit: async ({ value }) => {
      // What went wrong shows from the mutation.
      await save.mutateAsync(value).then(onSaved, () => undefined);
    },
  });

  return (
    <>
      <ResponsiveDialogBody>
        <form
          id={formId}
          className='space-y-4'
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name='name'>
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0}>
                <FieldLabel htmlFor={`${formId}-name`}>Name</FieldLabel>
                <Input
                  id={`${formId}-name`}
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
          <form.Subscribe selector={({ values }) => values}>
            {(values) => (
              <AccessSwitches
                value={values}
                onChange={({ startsWith, except }) => {
                  form.setFieldValue('startsWith', startsWith);
                  form.setFieldValue('except', except);
                }}
              />
            )}
          </form.Subscribe>
          {save.isError && (
            <Alert variant='destructive'>
              <AlertDescription>{reasonOf(save.error)}</AlertDescription>
            </Alert>
          )}
        </form>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <ResponsiveDialogClose asChild>
          <Button variant='outline'>Cancel</Button>
        </ResponsiveDialogClose>
        <Button type='submit' form={formId} disabled={save.isPending}>
          {save.isPending && <Spinner />}
          {role ? 'Save role' : 'Create role'}
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}

/** Makes a role for the workspace, or changes `role`. */
export function RoleDialog({
  workspaceId,
  role,
  children,
}: {
  workspaceId: string;
  role?: Role;
  /** The button that opens it. */
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <ResponsiveDialog open={isOpen} onOpenChange={setIsOpen}>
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
        <RoleForm
          workspaceId={workspaceId}
          role={role}
          onSaved={() => setIsOpen(false)}
        />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
