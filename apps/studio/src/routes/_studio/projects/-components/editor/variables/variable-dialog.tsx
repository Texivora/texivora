import { useForm } from '@tanstack/react-form';
import { getRouteApi } from '@tanstack/react-router';
import {
  createVariable,
  type Variable,
  type VariableScope,
  type VariableSource,
  variableKey,
  variableName,
} from '@texivora/kernel';
import { parseQuery, type QueryCollection } from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogClose,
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
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useStudioTabs } from '../../../../-components/tabs/state';
import { useCollections } from '../../../-hooks/collections';
import { useEditedPage } from '../../../-hooks/edited-page';
import { useSaveVariables, useVariables } from '../../../-hooks/variables';
import { allItemsSql } from '../../../-utils/variables';
import { ScopeSelect } from './scope-select';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);

type SourceKind = 'collection' | 'value' | 'parameter';

type VariableValues = {
  source: SourceKind;
  collectionId: string;
  value: string;
  from: 'search' | 'path';
  parameter: string;
  sample: string;
  name: string;
  scope: VariableScope;
};

const sourceKinds = {
  query: 'collection',
  value: 'value',
  parameter: 'parameter',
} as const satisfies Record<VariableSource['type'], SourceKind>;

const parameterName = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

function isSourceKind(value: string): value is SourceKind {
  return value === 'collection' || value === 'value' || value === 'parameter';
}

/** A name a variable can have, made from `text`, such as `blog_posts`. */
function nameFrom(text: string) {
  const name = text
    .replaceAll(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^[^A-Za-z]+/, '')
    .slice(0, 36);

  return name || 'data';
}

function valuesOf(
  variable: Variable | undefined,
  pageId: string,
): VariableValues {
  const source = variable?.source;

  return {
    source: source ? sourceKinds[source.type] : 'collection',
    collectionId: '',
    value: source?.type === 'value' ? String(source.value) : '',
    from: source?.type === 'parameter' ? source.from : 'search',
    parameter: source?.type === 'parameter' ? source.name : '',
    sample: source?.type === 'parameter' ? source.sample : '',
    name: variable?.name ?? '',
    scope: variable?.scope ?? { project: false, apps: [], pages: [pageId] },
  };
}

/** Where a new variable's data comes from, as chosen, and its first name. */
function newSource(values: VariableValues, collections: QueryCollection[]) {
  if (values.source === 'value') {
    return {
      source: { type: 'value', value: values.value } satisfies VariableSource,
      name: 'value',
    };
  }

  if (values.source === 'parameter') {
    return {
      source: {
        type: 'parameter',
        from: values.from,
        name: values.parameter,
        sample: values.sample,
      } satisfies VariableSource,
      name: values.parameter,
    };
  }

  const collection = collections.find(
    (item) => item.id === values.collectionId,
  );
  const parsed = collection
    ? parseQuery(allItemsSql(collection), collections)
    : null;

  if (!collection || !parsed?.query) {
    return null;
  }

  return {
    // A collection starts as all its items; its query can change later.
    source: {
      type: 'query',
      query: JSON.parse(JSON.stringify(parsed.query)),
      inputs: {},
    } satisfies VariableSource,
    name: collection.slug,
  };
}

/** Deletes the variable on a second click, which confirms it. */
function DeleteVariable({ onDelete }: { onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <Button
      type='button'
      variant={confirming ? 'destructive' : 'ghost'}
      className='mr-auto cursor-pointer'
      onClick={() => (confirming ? onDelete() : setConfirming(true))}
      onBlur={() => setConfirming(false)}
    >
      {confirming ? <Check /> : <Trash2 />}
      {confirming ? 'Confirm delete' : 'Delete'}
    </Button>
  );
}

/** A new variable's source and scope, or an existing one's settings. */
function VariableForm() {
  const { projectId } = pageRoute.useParams();
  const { variable: open } = pageRoute.useSearch();
  const navigate = pageRoute.useNavigate();
  const page = useEditedPage();
  const collections = useCollections();
  const { document } = useVariables();
  const save = useSaveVariables();
  const tabs = useStudioTabs();
  const editing = document.variables.find((item) => item.id === open);

  function close() {
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({ ...previous, variable: undefined }),
    });
  }

  function nameProblem(name: string) {
    if (name === '') {
      return editing ? 'Name the variable.' : undefined;
    }

    const checked = variableName.safeParse(name);

    if (!checked.success) {
      return checked.error.issues[0]?.message;
    }

    const taken = document.variables.some(
      (item) =>
        item.id !== editing?.id &&
        variableKey(item.name) === variableKey(checked.data),
    );

    return taken ? `Another variable is called ${name}.` : undefined;
  }

  const form = useForm({
    defaultValues: valuesOf(editing, page.id),
    onSubmit: async ({ value }) => {
      if (editing) {
        const source: VariableSource =
          editing.source.type === 'query'
            ? editing.source
            : (newSource(value, collections)?.source ?? editing.source);

        await save.mutateAsync((current) => ({
          ...current,
          variables: current.variables.map((item) =>
            item.id === editing.id
              ? { ...item, name: value.name, scope: value.scope, source }
              : item,
          ),
        }));
        close();

        return;
      }

      const made = newSource(value, collections);

      if (!made) {
        return;
      }

      await save.mutateAsync((current) => {
        const created = createVariable(
          current,
          value.name || nameFrom(made.name),
          made.source,
          page.id,
        );

        return {
          ...current,
          variables: [...current.variables, { ...created, scope: value.scope }],
        };
      });
      close();
    },
  });

  function remove() {
    if (!editing) {
      return;
    }

    save.mutate(
      (current) => ({
        ...current,
        variables: current.variables.filter((item) => item.id !== editing.id),
      }),
      {
        onSuccess: () => {
          tabs.setVariableDraft(projectId, editing.id, undefined);
          close();
        },
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? editing.name : 'New variable'}</DialogTitle>
        <DialogDescription>
          {editing
            ? 'Rename it, or choose the pages it is offered on.'
            : 'Data for pages: a collection’s items, a fixed value or a parameter of the address.'}
        </DialogDescription>
      </DialogHeader>
      <form
        className='space-y-4'
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void form.handleSubmit().catch(() => undefined);
        }}
      >
        {!editing && (
          <form.Field name='source'>
            {(field) => (
              <SegmentedControl
                aria-label='Source'
                value={field.state.value}
                onValueChange={(next) => {
                  if (isSourceKind(next)) {
                    field.handleChange(next);
                  }
                }}
              >
                <SegmentedControlItem
                  value='collection'
                  className='h-7 w-auto px-2.5'
                >
                  Collection
                </SegmentedControlItem>
                <SegmentedControlItem
                  value='value'
                  className='h-7 w-auto px-2.5'
                >
                  Fixed value
                </SegmentedControlItem>
                <SegmentedControlItem
                  value='parameter'
                  className='h-7 w-auto px-2.5'
                >
                  Address parameter
                </SegmentedControlItem>
              </SegmentedControl>
            )}
          </form.Field>
        )}
        <form.Subscribe selector={(state) => state.values.source}>
          {(source) => (
            <>
              {source === 'collection' && !editing && (
                <form.Field
                  name='collectionId'
                  validators={{
                    onSubmit: ({ value }) =>
                      value ? undefined : { message: 'Choose a collection.' },
                  }}
                >
                  {(field) => (
                    <Field className='gap-1'>
                      <FieldLabel htmlFor='variable-collection'>
                        Collection
                      </FieldLabel>
                      <Select
                        value={field.state.value}
                        onValueChange={field.handleChange}
                      >
                        <SelectTrigger id='variable-collection'>
                          <SelectValue placeholder='Choose a collection' />
                        </SelectTrigger>
                        <SelectContent>
                          {collections.map((collection) => (
                            <SelectItem
                              key={collection.id}
                              value={collection.id}
                            >
                              {collection.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FieldDescription>
                        It starts as all the collection’s items. Change its
                        query to filter or sort them.
                      </FieldDescription>
                      <FieldError errors={field.state.meta.errors} />
                    </Field>
                  )}
                </form.Field>
              )}
              {source === 'value' && (
                <form.Field name='value'>
                  {(field) => (
                    <Field className='gap-1'>
                      <FieldLabel htmlFor='variable-value'>Value</FieldLabel>
                      <Input
                        id='variable-value'
                        value={field.state.value}
                        maxLength={2000}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                      />
                    </Field>
                  )}
                </form.Field>
              )}
              {source === 'parameter' && (
                <div className='grid grid-cols-2 gap-3'>
                  <form.Field name='from'>
                    {(field) => (
                      <Field className='gap-1'>
                        <FieldLabel htmlFor='variable-from'>From</FieldLabel>
                        <Select
                          value={field.state.value}
                          onValueChange={(next) =>
                            field.handleChange(
                              next === 'path' ? 'path' : 'search',
                            )
                          }
                        >
                          <SelectTrigger id='variable-from'>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value='search'>The search</SelectItem>
                            <SelectItem value='path'>The path</SelectItem>
                          </SelectContent>
                        </Select>
                      </Field>
                    )}
                  </form.Field>
                  <form.Field
                    name='parameter'
                    validators={{
                      onSubmit: ({ value }) =>
                        parameterName.test(value)
                          ? undefined
                          : { message: 'Use letters, digits and underscores.' },
                    }}
                  >
                    {(field) => (
                      <Field className='gap-1'>
                        <FieldLabel htmlFor='variable-parameter'>
                          Parameter
                        </FieldLabel>
                        <Input
                          id='variable-parameter'
                          placeholder='slug'
                          value={field.state.value}
                          maxLength={64}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                        />
                        <FieldError errors={field.state.meta.errors} />
                      </Field>
                    )}
                  </form.Field>
                  <form.Field name='sample'>
                    {(field) => (
                      <Field className='col-span-2 gap-1'>
                        <FieldLabel htmlFor='variable-sample'>
                          Sample
                        </FieldLabel>
                        <Input
                          id='variable-sample'
                          value={field.state.value}
                          maxLength={1000}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                        />
                        <FieldDescription>
                          What the canvas shows while you design.
                        </FieldDescription>
                      </Field>
                    )}
                  </form.Field>
                </div>
              )}
            </>
          )}
        </form.Subscribe>
        <form.Field
          name='name'
          validators={{
            onSubmit: ({ value }) => {
              const message = nameProblem(value);

              return message ? { message } : undefined;
            },
          }}
        >
          {(field) => (
            <Field className='gap-1'>
              <FieldLabel htmlFor='variable-name'>Name</FieldLabel>
              <Input
                id='variable-name'
                placeholder={editing ? undefined : 'Named after its source'}
                value={field.state.value}
                maxLength={40}
                onChange={(event) => field.handleChange(event.target.value)}
              />
              <FieldDescription>
                Elements show it as {field.state.value || 'name'} › column.
              </FieldDescription>
              <FieldError errors={field.state.meta.errors} />
            </Field>
          )}
        </form.Field>
        <form.Field name='scope'>
          {(field) => (
            <Field className='gap-1'>
              <FieldLabel htmlFor='variable-scope'>Offered on</FieldLabel>
              <ScopeSelect
                id='variable-scope'
                value={field.state.value}
                onChange={field.handleChange}
              />
            </Field>
          )}
        </form.Field>
        <DialogFooter>
          {editing && <DeleteVariable onDelete={remove} />}
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(pending) => (
              <>
                <DialogClose asChild>
                  <Button
                    type='button'
                    variant='outline'
                    disabled={pending}
                    className='cursor-pointer'
                  >
                    Cancel
                  </Button>
                </DialogClose>
                <Button
                  type='submit'
                  disabled={pending}
                  className='cursor-pointer'
                >
                  {editing ? 'Save' : 'Create variable'}
                </Button>
              </>
            )}
          </form.Subscribe>
        </DialogFooter>
      </form>
    </>
  );
}

/** The form, once the variable it changes has loaded. */
function VariableDialogContent() {
  const { variable: open } = pageRoute.useSearch();
  const { document, loaded } = useVariables();
  const missing =
    open !== 'new' && !document.variables.some((item) => item.id === open);

  if (!loaded || missing) {
    return (
      <DialogHeader>
        <DialogTitle>Variable</DialogTitle>
        <DialogDescription role='status'>
          {loaded
            ? 'This variable may have been deleted.'
            : 'Loading the variable…'}
        </DialogDescription>
      </DialogHeader>
    );
  }

  return <VariableForm />;
}

/**
 * The variable dialog the address opens: a new variable, scoped to this
 * page unless chosen otherwise, or one variable's settings.
 */
export function VariableDialog() {
  const { variable: open } = pageRoute.useSearch();
  const navigate = pageRoute.useNavigate();

  return (
    <Dialog
      open={open !== undefined}
      onOpenChange={(next) => {
        if (!next) {
          void navigate({
            to: '.',
            resetScroll: false,
            search: (previous) => ({ ...previous, variable: undefined }),
          });
        }
      }}
    >
      <DialogContent>
        {open !== undefined && <VariableDialogContent key={open} />}
      </DialogContent>
    </Dialog>
  );
}
