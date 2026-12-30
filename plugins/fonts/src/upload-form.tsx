import { useForm } from '@tanstack/react-form';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import {
  ResponsiveDialogBody,
  ResponsiveDialogDescription,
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
import { Spinner } from '@texivora/ui/components/spinner';
import { useId } from 'react';
import { base64Of, type ChosenFile, describeFile } from './font-files';
import {
  type Fallback,
  fallback,
  fontName,
  uploadedFile,
  weights,
} from './index';
import { reasonOf, useUploadFont } from './use-fonts';

const kinds = {
  'sans-serif': 'Sans serif',
  serif: 'Serif',
  monospace: 'Monospace',
} satisfies Record<Fallback, string>;
const allWeights = '100 900';

/** The cut of a font that one file has, which its name often says. */
function FileFields({
  value: { file, weight, isItalic },
  onChange,
}: {
  value: ChosenFile;
  onChange: (value: ChosenFile) => void;
}) {
  return (
    <li className='flex flex-wrap items-center gap-2 p-2'>
      <span className='min-w-0 flex-1 truncate pl-1'>{file.name}</span>
      <Select
        value={weight}
        onValueChange={(next) =>
          onChange({
            file,
            isItalic,
            weight: uploadedFile.shape.weight.parse(next),
          })
        }
      >
        <SelectTrigger aria-label={`Weight of ${file.name}`} size='sm'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={allWeights}>All weights</SelectItem>
          {weights.map((item) => (
            <SelectItem key={item} value={item}>
              {item}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={isItalic ? 'italic' : 'upright'}
        onValueChange={(next) =>
          onChange({ file, weight, isItalic: next === 'italic' })
        }
      >
        <SelectTrigger aria-label={`Style of ${file.name}`} size='sm'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='upright'>Upright</SelectItem>
          <SelectItem value='italic'>Italic</SelectItem>
        </SelectContent>
      </Select>
    </li>
  );
}

const start: { name: string; fallback: Fallback; files: ChosenFile[] } = {
  name: '',
  fallback: 'sans-serif',
  files: [],
};

/** Adds a font from the files that someone has of it. */
export function UploadForm({
  projectId,
  onDone,
}: {
  projectId: string;
  onDone: () => void;
}) {
  const id = useId();
  const upload = useUploadFont(projectId);
  const form = useForm({
    defaultValues: start,
    onSubmit: async ({ value }) => {
      const files = await Promise.all(
        value.files.map(async ({ file, weight, isItalic }) => ({
          name: value.name.trim(),
          fallback: value.fallback,
          weight,
          isItalic,
          content: await base64Of(file),
        })),
      );

      // What went wrong shows from the mutation.
      await upload.mutateAsync(files).then(onDone, () => undefined);
    },
  });

  return (
    <>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>Upload a font</ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          Only use fonts that you may put on a website. Your license says so.
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <ResponsiveDialogBody className='space-y-4'>
        <form.Field
          name='files'
          validators={{
            onSubmit: ({ value }) => {
              if (value.length === 0) {
                return { message: 'Choose at least one file.' };
              }

              return value.some(({ file }) => file.size > 2 * 1024 * 1024)
                ? { message: 'A font file can have up to 2 MB.' }
                : undefined;
            },
          }}
        >
          {({ state, handleChange }) => (
            <Field data-invalid={state.meta.errors.length > 0}>
              <FieldLabel htmlFor={`${id}-files`}>Files</FieldLabel>
              <Input
                id={`${id}-files`}
                type='file'
                accept='.woff2,font/woff2'
                multiple
                onChange={({ target }) => {
                  const files = [...(target.files ?? [])].map((file) => ({
                    file,
                    ...describeFile(file.name),
                  }));
                  const [first] = files;
                  handleChange(
                    files.map(({ file, weight, isItalic }) => ({
                      file,
                      weight,
                      isItalic,
                    })),
                  );

                  if (first && !form.getFieldValue('name')) {
                    form.setFieldValue('name', first.family);
                  }
                }}
              />
              <FieldDescription>
                WOFF2 files, one for each weight or one with all of them.
              </FieldDescription>
              <FieldError errors={state.meta.errors} />
              {state.value.length > 0 && (
                <ul className='divide-y rounded-md border'>
                  {state.value.map((value, index) => (
                    <FileFields
                      key={value.file.name}
                      value={value}
                      onChange={(next) =>
                        handleChange(state.value.with(index, next))
                      }
                    />
                  ))}
                </ul>
              )}
            </Field>
          )}
        </form.Field>
        <form.Field name='name' validators={{ onSubmit: fontName }}>
          {({ state, handleBlur, handleChange }) => (
            <Field data-invalid={state.meta.errors.length > 0}>
              <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
              <Input
                id={`${id}-name`}
                maxLength={60}
                value={state.value}
                onBlur={handleBlur}
                onChange={(event) => handleChange(event.target.value)}
              />
              <FieldError errors={state.meta.errors} />
            </Field>
          )}
        </form.Field>
        <form.Field name='fallback'>
          {({ state, handleChange }) => (
            <Field>
              <FieldLabel htmlFor={`${id}-kind`}>Kind</FieldLabel>
              <Select
                value={state.value}
                onValueChange={(value) => handleChange(fallback.parse(value))}
              >
                <SelectTrigger id={`${id}-kind`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(kinds).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>
                What draws the text until the font is loaded.
              </FieldDescription>
            </Field>
          )}
        </form.Field>
        {upload.isError && (
          <Alert variant='destructive'>
            <AlertDescription>{reasonOf(upload.error)}</AlertDescription>
          </Alert>
        )}
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button type='button' variant='outline' onClick={onDone}>
          Back
        </Button>
        <Button
          type='button'
          disabled={upload.isPending}
          onClick={() => void form.handleSubmit()}
        >
          {upload.isPending && <Spinner />}
          Add font
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}
