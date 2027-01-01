import { useForm } from '@tanstack/react-form';
import { agentTool, type ToolStep, toolSteps } from '@texivora/core-plugin';
import { useAllowed } from '@texivora/plugin-sdk-react';
import { ScreenActions } from '@texivora/tabs-plugin/react';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { Switch } from '@texivora/ui/components/switch';
import { Textarea } from '@texivora/ui/components/textarea';
import { ArrowLeft } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { allParts, fieldsOf, type Part, partOf } from './fields';
import { mcpServer, type SavedTool, type ToolDraft } from './index';
import { StepsField } from './steps-field';
import {
  reasonOf,
  useRemoveTool,
  useSaveTool,
  useToolParts,
  useTools,
} from './use-tools';

type ToolHeaderProps = {
  title: ReactNode;
  list: string;
  actions?: ReactNode;
};

function ToolHeader({ title, list, actions }: ToolHeaderProps) {
  return (
    <div className='flex min-w-0 flex-1 flex-wrap items-center gap-2'>
      <Button variant='ghost' size='icon-sm' asChild>
        <a href={list} aria-label='All tools'>
          <ArrowLeft />
        </a>
      </Button>
      <h2 className='min-w-0 flex-1 truncate font-medium'>{title}</h2>
      {actions}
    </div>
  );
}

/** The bar with the way back, and what is open below. */
function EditorArea({
  children,
  ...header
}: ToolHeaderProps & {
  children: ReactNode;
}) {
  return (
    <div className='flex min-h-0 flex-1 flex-col text-sm'>
      <ScreenActions>
        <ToolHeader {...header} />
      </ScreenActions>
      {children}
    </div>
  );
}

export function ToolLoadingHeader({
  isNew,
  list,
}: {
  isNew: boolean;
  list: string;
}) {
  const canSave = useAllowed(mcpServer, 'save');

  return (
    <ToolHeader
      title={isNew ? 'New tool' : <Skeleton className='h-4 w-32' />}
      list={list}
      actions={
        canSave && (
          <Button size='sm' disabled>
            Save
          </Button>
        )
      }
    />
  );
}

export function ToolLoadingContent() {
  return (
    <div
      role='status'
      aria-label='Loading the tool'
      className='mx-auto w-full max-w-3xl space-y-6 p-4'
    >
      <Field>
        <FieldTitle>Name</FieldTitle>
        <Skeleton className='h-9 w-full' />
      </Field>
      <Field>
        <FieldTitle>What it does</FieldTitle>
        <Skeleton className='h-16 w-full' />
        <FieldDescription>
          Agents read this to know when to use it.
        </FieldDescription>
      </Field>
      <Field>
        <FieldTitle>Steps</FieldTitle>
        <FieldDescription>
          They run in this order. If one fails, nothing is changed.
        </FieldDescription>
        <Skeleton className='h-9 w-full' />
      </Field>
    </div>
  );
}

/** What is wrong with the steps, for someone who tries to save them. */
function stepsProblem(steps: readonly ToolStep[], parts: readonly Part[]) {
  const checked = toolSteps.safeParse(steps);

  if (!checked.success) {
    const [issue] = checked.error.issues;

    return issue?.path.length === 0 ||
      issue?.path.at(-1) === 'name' ||
      issue?.path.at(-1) === 'allowedFiles'
      ? issue.message
      : 'Fill in every value.';
  }

  const isIncomplete = steps.some((step) => {
    const part = partOf(step, parts);

    return (
      !part ||
      fieldsOf(part.input).some(({ name, isRequired }) => {
        const value = step.values[name];

        return value
          ? value.from === 'fixed' && value.value === ''
          : isRequired;
      })
    );
  });

  return isIncomplete ? 'Fill in every value.' : undefined;
}

function RemoveTool({
  projectId,
  tool: { id, title },
  onDone,
}: {
  projectId: string;
  tool: SavedTool;
  onDone: () => void;
}) {
  const remove = useRemoveTool(projectId);

  return (
    <AlertDialog onOpenChange={() => remove.reset()}>
      <AlertDialogTrigger asChild>
        <Button type='button' variant='ghost' size='sm'>
          Remove
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {title}?</AlertDialogTitle>
          <AlertDialogDescription>
            Agents can’t use it any more, and it can’t be brought back. To keep
            it for later, turn it off instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {remove.isError && (
          <Alert variant='destructive'>
            <AlertDescription>{reasonOf(remove.error)}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant='destructive'
            disabled={remove.isPending}
            onClick={() => remove.mutate(id, { onSuccess: onDone })}
          >
            {remove.isPending && <Spinner />}
            Remove
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ToolForm({
  projectId,
  tool,
  parts,
  list,
  onDone,
}: {
  projectId: string;
  tool: SavedTool | undefined;
  parts: readonly Part[];
  list: string;
  onDone: () => void;
}) {
  const id = useId();
  const save = useSaveTool(projectId);
  const canRemove = useAllowed(mcpServer, 'remove');
  const defaultValues: Omit<ToolDraft, 'id'> = {
    title: tool?.title ?? '',
    description: tool?.description ?? '',
    steps: tool?.steps ?? [],
    waits: tool?.waits ?? false,
  };
  const form = useForm({
    defaultValues,
    onSubmit: ({ value }) =>
      // What went wrong shows from the mutation.
      save
        .mutateAsync({ ...value, ...(tool && { id: tool.id }) })
        .then(onDone, () => undefined),
  });

  return (
    <EditorArea
      title={tool?.title ?? 'New tool'}
      list={list}
      actions={
        <>
          <form.Subscribe
            selector={({ submissionAttempts, isValid }) =>
              submissionAttempts > 0 && !isValid
            }
          >
            {(isIncomplete) => (
              <span role='status' className='text-xs text-muted-foreground'>
                {isIncomplete && 'Something is missing below.'}
              </span>
            )}
          </form.Subscribe>
          {tool && canRemove && (
            <RemoveTool projectId={projectId} tool={tool} onDone={onDone} />
          )}
          <Button type='submit' form={id} size='sm' disabled={save.isPending}>
            {save.isPending && <Spinner />} Save
          </Button>
        </>
      }
    >
      <form
        id={id}
        className='min-h-0 flex-1 overflow-y-auto p-4 pb-24'
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <div className='mx-auto max-w-3xl space-y-6'>
          {save.isError && (
            <Alert variant='destructive'>
              <AlertDescription>{reasonOf(save.error)}</AlertDescription>
            </Alert>
          )}
          <form.Field
            name='title'
            validators={{ onSubmit: agentTool.shape.title }}
          >
            {({ state, handleBlur, handleChange }) => (
              <Field data-invalid={state.meta.errors.length > 0}>
                <FieldLabel htmlFor={`${id}-title`}>Name</FieldLabel>
                <Input
                  id={`${id}-title`}
                  maxLength={60}
                  placeholder='e.g. Update the menu'
                  value={state.value}
                  onBlur={handleBlur}
                  onChange={({ target }) => handleChange(target.value)}
                />
                <FieldError errors={state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <form.Field
            name='description'
            validators={{ onSubmit: agentTool.shape.description }}
          >
            {({ state, handleBlur, handleChange }) => (
              <Field data-invalid={state.meta.errors.length > 0}>
                <FieldLabel htmlFor={`${id}-description`}>
                  What it does
                </FieldLabel>
                <Textarea
                  id={`${id}-description`}
                  maxLength={1000}
                  placeholder='e.g. Replaces the menu on the site with a new PDF. Use it when the menu changes.'
                  value={state.value}
                  onBlur={handleBlur}
                  onChange={({ target }) => handleChange(target.value)}
                />
                <FieldDescription>
                  Agents read this to know when to use it.
                </FieldDescription>
                <FieldError errors={state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <form.Field
            name='steps'
            validators={{
              onSubmit: ({ value }) => {
                const message = stepsProblem(value, parts);

                return message ? { message } : undefined;
              },
            }}
          >
            {({ state, handleChange }) => (
              <FieldSet className='gap-3'>
                <FieldLegend variant='label' className='mb-0'>
                  Steps
                </FieldLegend>
                <FieldDescription>
                  They run in this order. If one fails, nothing is changed.
                </FieldDescription>
                <StepsField
                  projectId={projectId}
                  steps={state.value}
                  parts={parts}
                  onChange={handleChange}
                />
                <FieldError errors={state.meta.errors} />
              </FieldSet>
            )}
          </form.Field>
          <form.Field name='waits'>
            {({ state, handleChange }) => (
              <Field orientation='horizontal'>
                <FieldContent>
                  <FieldLabel htmlFor={`${id}-waits`}>
                    Ask someone first
                  </FieldLabel>
                  <FieldDescription>
                    What an agent does with it waits here until someone accepts
                    it. Otherwise it is saved at once.
                  </FieldDescription>
                </FieldContent>
                <Switch
                  id={`${id}-waits`}
                  checked={state.value}
                  onCheckedChange={handleChange}
                />
              </Field>
            )}
          </form.Field>
        </div>
      </form>
    </EditorArea>
  );
}

/** Makes a tool, or changes the one with this ID. */
export function ToolEditor({
  projectId,
  id,
  list,
  onDone,
}: {
  projectId: string;
  id: string | undefined;
  list: string;
  onDone: () => void;
}) {
  const tools = useTools(projectId);
  const parts = useToolParts(projectId);
  const canSave = useAllowed(mcpServer, 'save');
  const problem = tools.error ?? parts.error;

  if (!problem && (tools.isPending || parts.isPending)) {
    return (
      <>
        <ScreenActions>
          <ToolLoadingHeader isNew={!id} list={list} />
        </ScreenActions>
        <ToolLoadingContent />
      </>
    );
  }

  const tool = tools.data?.find((other) => other.id === id);

  if (!parts.data || !canSave || (id && !tool)) {
    return (
      <EditorArea title='Tool' list={list}>
        <Alert variant='destructive' className='m-4 w-auto'>
          <AlertDescription>
            {problem ? reasonOf(problem) : 'This tool is not there any more.'}
          </AlertDescription>
        </Alert>
      </EditorArea>
    );
  }

  return (
    <ToolForm
      projectId={projectId}
      tool={tool}
      parts={allParts(parts.data)}
      list={list}
      onDone={onDone}
    />
  );
}
