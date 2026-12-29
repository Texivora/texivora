import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { CollectionField, ItemValue, PageAction } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Switch } from '@texivora/ui/components/switch';
import { Textarea } from '@texivora/ui/components/textarea';
import { ImageIcon, X } from 'lucide-react';
import { useState } from 'react';
import { applicationQueryOptions } from '../../../../-utils/queries';
import { AssetPicker } from '../../../-components/assets/picker';
import { useProjectPermission } from '../../../-hooks/project-access';
import { assetUrl } from '../../../-utils/asset-files';
import { pageTargetsQueryOptions } from '../../../-utils/pages';
import { DateInput } from './date-input';
import { FormattedInput } from './formatted-input';
import { ReferenceInput } from './reference-input';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

// Radix selects cannot hold an empty value, so "none" has its own.
const noValue = '__none';
const webAddress = '__url';

type FieldInputProps = {
  id: string;
  field: CollectionField;
  value: ItemValue | undefined;
  onChange: (value: ItemValue | undefined) => void;
  disabled: boolean;
  /** What an empty date says instead of asking for one. */
  dateHint?: string | undefined;
};

/** Edits one field's value with the control its type needs. */
export function FieldInput({
  id,
  field,
  value,
  onChange,
  disabled,
  dateHint,
}: FieldInputProps) {
  switch (field.type) {
    case 'text': {
      return (
        <Input
          id={id}
          maxLength={500}
          value={typeof value === 'string' ? value : ''}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value || undefined)}
        />
      );
    }

    case 'date': {
      return (
        <DateInput
          id={id}
          name={field.name}
          value={typeof value === 'string' ? value : undefined}
          required={field.required}
          placeholder={dateHint}
          disabled={disabled}
          onChange={onChange}
        />
      );
    }

    case 'long-text': {
      return (
        <Textarea
          id={id}
          rows={5}
          maxLength={10_000}
          value={typeof value === 'string' ? value : ''}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value || undefined)}
        />
      );
    }

    case 'formatted': {
      return (
        <FormattedInput
          id={id}
          value={typeof value === 'string' ? value : ''}
          disabled={disabled}
          onChange={(next) => onChange(next || undefined)}
        />
      );
    }

    case 'number': {
      return (
        <Input
          id={id}
          type='number'
          step='any'
          value={typeof value === 'number' ? value : ''}
          disabled={disabled}
          onChange={(event) =>
            onChange(
              event.target.value === ''
                ? undefined
                : event.target.valueAsNumber,
            )
          }
        />
      );
    }

    case 'boolean': {
      return (
        <Switch
          id={id}
          checked={value === true}
          disabled={disabled}
          onCheckedChange={(checked) => onChange(checked)}
        />
      );
    }

    case 'choice': {
      return (
        <Select
          value={typeof value === 'string' ? value : noValue}
          disabled={disabled}
          onValueChange={(next) =>
            onChange(next === noValue ? undefined : next)
          }
        >
          <SelectTrigger id={id} className='w-full'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={noValue}>None</SelectItem>
            {field.options.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }

    case 'image': {
      return (
        <ImageInput
          id={id}
          value={typeof value === 'string' ? value : undefined}
          disabled={disabled}
          onChange={onChange}
        />
      );
    }

    case 'link': {
      return (
        <LinkInput
          id={id}
          value={typeof value === 'object' ? value : undefined}
          disabled={disabled}
          onChange={onChange}
        />
      );
    }

    case 'reference': {
      return (
        <ReferenceInput
          id={id}
          field={field}
          value={typeof value === 'string' ? value : undefined}
          disabled={disabled}
          onChange={onChange}
        />
      );
    }
  }
}

/** An image of the project's library, chosen with the asset picker. */
function ImageInput({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: string | undefined;
  disabled: boolean;
  onChange: (value: string | undefined) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const [picking, setPicking] = useState(false);

  return (
    <div className='flex items-center gap-2'>
      {value ? (
        <img
          src={assetUrl(projectId, value)}
          alt=''
          className='size-12 rounded-md border object-cover'
        />
      ) : (
        <span className='flex size-12 items-center justify-center rounded-md border text-muted-foreground'>
          <ImageIcon className='size-4' />
        </span>
      )}
      {!disabled && (
        <AssetPicker
          open={picking}
          onOpenChange={setPicking}
          onPick={(image) => {
            setPicking(false);
            onChange(image.assetId);
          }}
        >
          <Button
            id={id}
            type='button'
            size='sm'
            variant='outline'
            className='cursor-pointer'
          >
            {value ? 'Replace image' : 'Choose image'}
          </Button>
        </AssetPicker>
      )}
      {value && !disabled && (
        <Button
          type='button'
          size='icon'
          variant='ghost'
          aria-label='Remove image'
          className='cursor-pointer'
          onClick={() => onChange(undefined)}
        >
          <X />
        </Button>
      )}
    </div>
  );
}

/**
 * The pages of the project's open apps, for links to them, named with their
 * app when there is more than one. Only those who edit content list them.
 */
function useProjectPages() {
  const { projectId } = projectRoute.useParams();
  const canEdit = useProjectPermission('editor.editItems');
  const projects = useQuery(applicationQueryOptions());
  const targets = useQuery({
    ...pageTargetsQueryOptions(projectId),
    enabled: canEdit,
  });
  const project = projects.data?.find((item) => item.id === projectId);
  const pages = targets.data ?? [];
  const apps = new Set(pages.map((page) => page.partId));

  return {
    pages: pages.map((page) => {
      const app = project?.parts.find((part) => part.id === page.partId);

      return {
        id: page.id,
        label: apps.size > 1 && app ? `${app.name} · ${page.name}` : page.name,
      };
    }),
    failed: targets.isError,
  };
}

/** A page of the project or a web address. */
function LinkInput({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: PageAction | undefined;
  disabled: boolean;
  onChange: (value: PageAction | undefined) => void;
}) {
  const { pages, failed } = useProjectPages();
  const [typingAddress, setTypingAddress] = useState(value?.type === 'openUrl');
  const chosen = value?.type === 'navigate' ? value.pageId : undefined;
  const selected = chosen ?? (typingAddress ? webAddress : noValue);
  // A linked page whose name is not listed, for viewers or while loading.
  const unlisted =
    chosen !== undefined && !pages.some((page) => page.id === chosen);

  return (
    <div className='space-y-2'>
      <Select
        value={selected}
        disabled={disabled}
        onValueChange={(next) => {
          setTypingAddress(next === webAddress);

          if (next === noValue || next === webAddress) {
            onChange(undefined);

            return;
          }

          onChange({ type: 'navigate', pageId: next });
        }}
      >
        <SelectTrigger id={id} className='w-full'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={noValue}>None</SelectItem>
          <SelectItem value={webAddress}>Web address</SelectItem>
          {unlisted && <SelectItem value={chosen}>A project page</SelectItem>}
          {pages.map((page) => (
            <SelectItem key={page.id} value={page.id}>
              {page.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {failed && (
        <p role='alert' className='text-xs text-destructive'>
          The project's pages could not be loaded.
        </p>
      )}
      {typingAddress && (
        <Input
          aria-label='Web address'
          type='url'
          placeholder='https://'
          maxLength={2048}
          disabled={disabled}
          value={value?.type === 'openUrl' ? value.url : ''}
          onChange={(event) =>
            onChange(
              event.target.value
                ? { type: 'openUrl', url: event.target.value }
                : undefined,
            )
          }
        />
      )}
    </div>
  );
}
