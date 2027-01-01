import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import type { SvgPack } from '@texivora/icons-plugin';
import { Button } from '@texivora/ui/components/button';
import { useState } from 'react';
import {
  readSvgFilesMutationOptions,
  uploadedPack,
  uploadPackMutationOptions,
} from '../../../../-utils/icon-packs';
import { usePluginSearch } from '../../-hooks/plugin-search';
import { PluginTextField } from '../text-field';
import { PackProgress } from './pack-progress';
import { SvgDrop } from './svg-drop';
import { LeftOutFiles, SvgPackPreview } from './svg-pack-preview';
import { TextColorField } from './text-color-field';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** What a form asks about who made a pack, by the name of its field. */
const creditFields = [
  { name: 'author', label: 'Icons by', placeholder: '', hint: undefined },
  {
    name: 'license',
    label: 'License',
    placeholder: 'Our own icons',
    hint: 'How you may use them, such as the license you bought.',
  },
  {
    name: 'website',
    label: 'Website',
    placeholder: 'https://',
    hint: 'Where their license is, or your own site if you drew them.',
  },
] as const;

/** Turns someone's SVG files into an icon pack for their workspace. */
export function UploadPack() {
  const [progress, setProgress] = useState<number | null>(null);
  const read = useMutation({
    ...readSvgFilesMutationOptions(setProgress),
    onMutate: () => setProgress(null),
  });

  if (read.isPending) {
    return <PackProgress label='Reading the files' percent={progress} />;
  }

  if (read.data) {
    return <PackForm pack={read.data} onDiscard={() => read.reset()} />;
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
  onDiscard,
}: {
  pack: SvgPack;
  onDiscard: () => void;
}) {
  const { projectId } = projectRoute.useParams();
  const search = usePluginSearch();
  const navigate = useNavigate();
  const [progress, setProgress] = useState<number | null>(null);
  const upload = useMutation({
    ...uploadPackMutationOptions(projectId, pack, setProgress),
    onMutate: () => setProgress(null),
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
          void navigate({
            to: '/projects/$projectId/plugins/$pluginId',
            params: { projectId, pluginId },
            search,
          });
        },
      });
    },
  });

  return (
    <form
      className='space-y-5'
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
            <TextColorField
              checked={field.state.value}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
      )}
      <div className='grid gap-4 sm:grid-cols-2'>
        <form.Field name='name'>
          {(field) => (
            <PluginTextField
              field={field}
              label='Name'
              placeholder='Brand icons'
            />
          )}
        </form.Field>
        {creditFields.map(({ name, ...texts }) => (
          <form.Field key={name} name={name}>
            {(field) => <PluginTextField field={field} {...texts} />}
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
