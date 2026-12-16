import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import {
  type AddablePartKind,
  addablePartKind,
  isAppPart,
  partName,
  partNames,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import { Field, FieldError, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { RadioGroup } from '@texivora/ui/components/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { z } from 'zod';
import type { listProjects } from '../../../../../server/functions';
import { useStudioTabs } from '../../../-components/tabs/state';
import { notify } from '../../../-utils/notify';
import { copyReport } from '../../-utils/copy-report';
import {
  addPartMutationOptions,
  copyPartMutationOptions,
} from '../../-utils/part-mutations';
import { addableKinds, isOpenApp, partDetails } from '../../-utils/parts';
import { ArchivedParts } from './archived-parts';
import {
  PartChoice,
  PartChoiceContent,
  PartChoiceDescription,
  PartChoiceTitle,
} from './part-choice';
import { PartIcon } from './part-icon';

type Project = Awaited<ReturnType<typeof listProjects>>[number];

/** A new app starts blank unless it starts as a copy of another app. */
const blank = 'blank';

const schema = z.object({
  kind: addablePartKind,
  // Left empty, the part takes its kind's name.
  name: z.union([z.literal(''), partName]),
  // Blank, or the app the new one starts as a copy of.
  source: z.string(),
});

const descriptions = {
  web: 'Pages published together as a website.',
  mobile: 'An iPhone and Android app with its own pages.',
  extension: 'A browser extension with its own pages.',
  backend:
    'Data and logic that every app in the project shares. Coming soon: it starts empty.',
} satisfies Record<AddablePartKind, string>;

/** Adds an app or a backend to a project, or restores an archived part. */
export function AddPart({
  project,
  open,
}: {
  project: Project;
  open: boolean;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const tabs = useStudioTabs();
  const mutation = useMutation(addPartMutationOptions());
  const copy = useMutation(copyPartMutationOptions());
  const kinds = addableKinds(project.parts);
  const apps = project.parts.filter((part) =>
    isOpenApp(project.parts, part.id),
  );
  const hasWebApp = project.parts.some(
    (part) => part.kind === 'web' && !part.archived,
  );

  const form = useForm({
    defaultValues: { kind: kinds[0] ?? 'web', name: '', source: blank },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const source = apps.find((app) => app.id === value.source);

      if (source && isAppPart(value.kind)) {
        const copied = await copy.mutateAsync({
          data: {
            projectId: project.id,
            sourcePartId: source.id,
            kind: value.kind,
            name: value.name.trim() || undefined,
          },
        });
        form.reset();
        await openApp(copied.part.id);
        const report = copyReport(copied.notes);

        if (report) {
          notify.warning(`Copied ${source.name}`, report);
        } else {
          notify.success(`Copied ${source.name}`);
        }

        return;
      }

      const part = await mutation.mutateAsync({
        data: {
          projectId: project.id,
          kind: value.kind,
          name: value.name.trim() || undefined,
        },
      });
      form.reset();

      if (!isAppPart(part.kind)) {
        setOpen(false);

        return;
      }

      await openApp(part.id);
    },
  });

  /** A new app opens at its Home page. */
  async function openApp(partId: string) {
    await tabs.navigate(
      router.buildLocation({
        to: '/projects/$projectId/apps/$partId',
        params: { projectId: project.id, partId },
        search: {},
      }).href,
    );
  }

  function setOpen(next: boolean) {
    if (!next) {
      form.reset();
      mutation.reset();
      copy.reset();
    }

    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        panel: next ? 'add-part' : undefined,
      }),
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add to project</DialogTitle>
          <DialogDescription>
            Every part of {project.name} shares its members, theme and backend.
          </DialogDescription>
        </DialogHeader>
        <form
          className='space-y-4'
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit().catch(() => undefined);
          }}
        >
          <form.Field name='kind'>
            {(field) => (
              <RadioGroup
                aria-label='Part'
                value={field.state.value}
                onValueChange={(kind) =>
                  field.handleChange(addablePartKind.parse(kind))
                }
                className='grid gap-2'
              >
                {kinds.map((kind) => {
                  const { icon: Icon } = partDetails[kind];

                  return (
                    // A short name, with the description as separate context.
                    <PartChoice
                      key={kind}
                      value={kind}
                      aria-labelledby={`part-choice-${kind}`}
                      aria-describedby={`part-choice-${kind}-description`}
                    >
                      <PartIcon className='mt-0.5 text-muted-foreground'>
                        <Icon />
                      </PartIcon>
                      <PartChoiceContent>
                        <PartChoiceTitle id={`part-choice-${kind}`}>
                          {kind === 'web' && hasWebApp
                            ? 'Another Web app'
                            : partNames[kind]}
                        </PartChoiceTitle>
                        <PartChoiceDescription
                          id={`part-choice-${kind}-description`}
                        >
                          {descriptions[kind]}
                        </PartChoiceDescription>
                      </PartChoiceContent>
                    </PartChoice>
                  );
                })}
              </RadioGroup>
            )}
          </form.Field>
          <form.Field name='name'>
            {(field) => (
              <Field className='gap-1'>
                <FieldLabel htmlFor='new-part-name'>Name</FieldLabel>
                <form.Subscribe selector={(state) => state.values.kind}>
                  {(kind) => (
                    <Input
                      id='new-part-name'
                      placeholder={partNames[kind]}
                      value={field.state.value}
                      maxLength={60}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                    />
                  )}
                </form.Subscribe>
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          {apps.length > 0 && (
            <form.Subscribe selector={(state) => state.values.kind}>
              {(kind) =>
                isAppPart(kind) && (
                  <form.Field name='source'>
                    {(field) => (
                      <Field className='gap-1'>
                        <FieldLabel htmlFor='new-part-source'>
                          Start from
                        </FieldLabel>
                        <Select
                          value={field.state.value}
                          onValueChange={field.handleChange}
                        >
                          <SelectTrigger
                            id='new-part-source'
                            aria-label='Start from'
                            className='w-full'
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={blank}>Blank</SelectItem>
                            {apps.map((app) => (
                              <SelectItem key={app.id} value={app.id}>
                                A copy of {app.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    )}
                  </form.Field>
                )
              }
            </form.Subscribe>
          )}
          {(mutation.isError || copy.isError) && (
            <p role='alert' className='text-sm text-destructive'>
              {(mutation.error ?? copy.error) instanceof Error
                ? (mutation.error ?? copy.error)!.message
                : 'Unable to add this part.'}
            </p>
          )}
          <ArchivedParts project={project} />
          <DialogFooter>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(pending) => (
                <Button
                  type='submit'
                  disabled={pending}
                  className='cursor-pointer'
                >
                  Add
                </Button>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
