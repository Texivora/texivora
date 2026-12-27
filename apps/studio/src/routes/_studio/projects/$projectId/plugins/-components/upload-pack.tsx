import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import { Field, FieldLabel } from '@texivora/ui/components/field';
import { useState } from 'react';
import { notify } from '../../../../-utils/notify';
import {
  readSvgFilesMutationOptions,
  type SvgPack,
  uploadedPack,
  uploadPackMutationOptions,
} from '../../../-utils/svg-files';
import { creditFields, PackField } from './pack-field';
import { PackProgress } from './pack-progress';
import { SvgDrop } from './svg-drop';
import { LeftOutFiles, SvgPackPreview } from './svg-pack-preview';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Turns someone's SVG files into an icon pack for their workspace. */
export function UploadPack({
  onAddingChange,
}: {
  onAddingChange: (adding: boolean) => void;
}) {
  const [progress, setProgress] = useState<number | null>(null);
  const read = useMutation({
    ...readSvgFilesMutationOptions(setProgress),
    onMutate: () => setProgress(null),
  });

  if (read.isPending) {
    return <PackProgress label='Reading the files' percent={progress} />;
  }

  if (read.data) {
    return (
      <PackForm
        pack={read.data}
        onAddingChange={onAddingChange}
        onDiscard={() => read.reset()}
      />
    );
  }

  return (
    <div className='space-y-3'>
      <SvgDrop onFiles={(files) => read.mutate(files)} />
      {read.isError && (
        <p role='alert' className='text-sm text-destructive'>
          {read.error.message}
        </p>
      )}
    </div>
  );
}

/** Asks what the files do not say, next to how the icons will look. */
function PackForm({
  pack,
  onAddingChange,
  onDiscard,
}: {
  pack: SvgPack;
  onAddingChange: (adding: boolean) => void;
  onDiscard: () => void;
}) {
  const { projectId } = projectRoute.useParams();
  const navigate = useNavigate();
  const [progress, setProgress] = useState<number | null>(null);
  const upload = useMutation({
    ...uploadPackMutationOptions(projectId, pack, setProgress),
    onMutate: () => {
      setProgress(null);
      onAddingChange(true);
    },
    onSettled: () => onAddingChange(false),
  });
  const form = useForm({
    defaultValues: {
      name: pack.folder.slice(0, 80),
      author: '',
      license: '',
      website: '',
      textColor: true,
    },
    validators: { onSubmit: uploadedPack },
    onSubmit: ({ value }) => {
      const values = uploadedPack.parse(value);

      upload.mutate(values, {
        onSuccess: (pluginId) => {
          notify.success(`Added ${values.name}`);
          void navigate({
            to: '/projects/$projectId/plugins/$pluginId',
            params: { projectId, pluginId },
          });
        },
      });
    },
  });

  return (
    <form
      className='space-y-5 p-1'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Subscribe selector={({ values }) => values.textColor}>
        {(textColor) => <SvgPackPreview pack={pack} textColor={textColor} />}
      </form.Subscribe>
      <LeftOutFiles files={pack.leftOut} />
      {pack.icons.some(({ icon }) => icon.textBody) && (
        <form.Field name='textColor'>
          {(field) => (
            <Field orientation='horizontal'>
              <Checkbox
                id='pack-text-color'
                className='cursor-pointer'
                checked={field.state.value}
                onCheckedChange={(checked) =>
                  field.handleChange(checked === true)
                }
              />
              <FieldLabel htmlFor='pack-text-color' className='cursor-pointer'>
                Icons with one color use the color of the text around them
              </FieldLabel>
            </Field>
          )}
        </form.Field>
      )}
      <div className='grid gap-4 sm:grid-cols-2'>
        <form.Field name='name'>
          {(field) => (
            <PackField field={field} label='Name' placeholder='Brand icons' />
          )}
        </form.Field>
        {creditFields.map(({ name, ...texts }) => (
          <form.Field key={name} name={name}>
            {(field) => <PackField field={field} {...texts} />}
          </form.Field>
        ))}
      </div>
      {upload.isError && (
        <p role='alert' className='text-sm text-destructive'>
          The pack was not added. {upload.error.message}
        </p>
      )}
      {upload.isPending ? (
        <PackProgress label='Adding the pack' percent={progress} />
      ) : (
        <div className='flex justify-end gap-2'>
          <Button
            type='button'
            variant='ghost'
            className='cursor-pointer'
            onClick={onDiscard}
          >
            Choose other files
          </Button>
          <Button type='submit' className='cursor-pointer'>
            Add pack
          </Button>
        </div>
      )}
    </form>
  );
}
