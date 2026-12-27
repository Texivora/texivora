import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@texivora/ui/components/field';
import { Spinner } from '@texivora/ui/components/spinner';
import { cn } from '@texivora/ui/lib/utils';
import { notify } from '../../../../-utils/notify';
import { useWorkspaceProjects } from '../../../-hooks/project-access';
import {
  changePluginMutationOptions,
  pluginForm,
  pluginValues,
} from '../../../-utils/edit-plugin';
import type { ProjectPlugin } from '../../../-utils/plugins';
import { creditFields, PackField } from './icon-packs/pack-field';

const pluginRoute = getRouteApi(
  '/_studio/projects/$projectId/plugins/$pluginId',
);

/** Changes a plugin of the workspace, for its owner. */
export function EditPlugin({ plugin }: { plugin: ProjectPlugin }) {
  const { edit } = pluginRoute.useSearch();
  const navigate = useNavigate();
  const { editable } = plugin;

  if (!editable) {
    return null;
  }

  function show(open: boolean) {
    void navigate({
      to: '.',
      replace: !open,
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        edit: open ? ('details' as const) : undefined,
      }),
    });
  }

  return (
    <>
      <Button
        size='sm'
        variant='outline'
        className='cursor-pointer'
        onClick={() => show(true)}
      >
        Edit
      </Button>
      <Dialog open={edit === 'details'} onOpenChange={show}>
        <DialogContent className='flex max-h-[85vh] flex-col sm:max-w-xl'>
          <DialogHeader>
            <DialogTitle>Edit {plugin.name}</DialogTitle>
            <DialogDescription>
              Every project that has it shows these changes.
            </DialogDescription>
          </DialogHeader>
          <PluginForm
            plugin={plugin}
            editable={editable}
            onDone={() => show(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function PluginForm({
  plugin,
  editable,
  onDone,
}: {
  plugin: ProjectPlugin;
  editable: NonNullable<ProjectPlugin['editable']>;
  onDone: () => void;
}) {
  const { projectId } = pluginRoute.useParams();
  const projects = useWorkspaceProjects();
  const hasCredits = editable.credits !== null;
  const schema = pluginForm(hasCredits);
  const save = useMutation(
    changePluginMutationOptions(projectId, plugin.id, hasCredits),
  );
  const form = useForm({
    defaultValues: pluginValues(plugin, editable, projects),
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => {
      const values = schema.parse(value);

      save.mutate(values, {
        onSuccess: () => {
          notify.success(`Saved ${values.name}`);
          onDone();
        },
      });
    },
  });

  return (
    <form
      className='flex min-h-0 flex-col gap-4'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      {/* Only the fields scroll, so saving and its errors stay in view. */}
      <div className='-mx-1 min-h-0 space-y-5 overflow-y-auto p-1'>
        <div className={cn('grid gap-4', hasCredits && 'sm:grid-cols-2')}>
          <form.Field name='name'>
            {(field) => <PackField field={field} label='Name' />}
          </form.Field>
          {hasCredits &&
            creditFields.map(({ name, ...texts }) => (
              <form.Field key={name} name={name}>
                {(field) => <PackField field={field} {...texts} />}
              </form.Field>
            ))}
        </div>
        <form.Field name='description'>
          {(field) => (
            <PackField
              field={field}
              label='Description'
              hint='Leave it empty to show how many icons it has and who made them.'
            />
          )}
        </form.Field>
        <FieldSet className='gap-3'>
          <FieldLegend variant='label'>Who can use it</FieldLegend>
          <form.Field name='everywhere'>
            {(field) => (
              <Field orientation='horizontal'>
                <Checkbox
                  id='plugin-everywhere'
                  className='cursor-pointer'
                  checked={field.state.value}
                  onCheckedChange={(checked) =>
                    field.handleChange(checked === true)
                  }
                />
                <FieldLabel
                  htmlFor='plugin-everywhere'
                  className='cursor-pointer'
                >
                  Every project in this workspace, also new ones
                </FieldLabel>
              </Field>
            )}
          </form.Field>
          <form.Subscribe selector={({ values }) => values.everywhere}>
            {(everywhere) =>
              !everywhere && (
                <form.Field name='projects'>
                  {(field) => (
                    <Field
                      className='gap-3'
                      data-invalid={!field.state.meta.isValid}
                    >
                      <FieldDescription>
                        Designers of these projects can install it.
                      </FieldDescription>
                      <ul className='max-h-48 space-y-3 overflow-y-auto rounded-lg border p-3'>
                        {projects.map(({ id, name }) => (
                          <li key={id}>
                            <Field orientation='horizontal'>
                              <Checkbox
                                id={`plugin-project-${id}`}
                                className='cursor-pointer'
                                checked={field.state.value.includes(id)}
                                onCheckedChange={(checked) =>
                                  field.handleChange((chosen) => [
                                    ...chosen.filter((item) => item !== id),
                                    ...(checked === true ? [id] : []),
                                  ])
                                }
                              />
                              <FieldLabel
                                htmlFor={`plugin-project-${id}`}
                                className='cursor-pointer font-normal'
                              >
                                {name}
                              </FieldLabel>
                            </Field>
                          </li>
                        ))}
                      </ul>
                      <FieldError errors={field.state.meta.errors} />
                    </Field>
                  )}
                </form.Field>
              )
            }
          </form.Subscribe>
        </FieldSet>
      </div>
      {save.isError && (
        <p role='alert' className='text-sm text-destructive'>
          Nothing was saved. {save.error.message}
        </p>
      )}
      <DialogFooter>
        <Button
          type='button'
          variant='ghost'
          className='cursor-pointer'
          onClick={onDone}
        >
          Cancel
        </Button>
        <Button
          type='submit'
          disabled={save.isPending}
          className='cursor-pointer'
        >
          {save.isPending && <Spinner />}
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
