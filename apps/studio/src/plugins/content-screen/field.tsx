import type { PageContent } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Textarea } from '@texivora/ui/components/textarea';
import { ImageIcon } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useProjectImages } from '../../routes/_studio/projects/-components/assets/project-images';
import type { Written } from './contents';

type TextContent = Extract<PageContent, { kind: 'text' }>;
type ImageContent = Extract<PageContent, { kind: 'image' }>;
type WrittenText = Extract<Written, { kind: 'text' }>;
type WrittenImage = Extract<Written, { kind: 'image' }>;

const pieceNames = { words: 'Text', link: 'Link' } as const;

/** What a place has as one text, or in the pieces between links and data. */
function TextField({
  content: { label, pieces },
  written,
  error,
  onChange,
}: {
  content: TextContent;
  written: WrittenText;
  error: string | undefined;
  onChange: (written: WrittenText) => void;
}) {
  const id = useId();
  const isWhole = pieces.length === 1;

  return (
    <Field aria-labelledby={id} data-invalid={!!error} className='gap-2'>
      <FieldTitle id={id}>{label}</FieldTitle>
      {pieces.map(({ kind, isLocked }, index) =>
        kind === 'value' ? (
          <FieldDescription key={`${kind}-${index}`}>
            Here comes something from your data.
          </FieldDescription>
        ) : (
          <Textarea
            key={`${kind}-${index}`}
            aria-label={isWhole ? label : `${pieceNames[kind]} of ${label}`}
            aria-invalid={kind === 'link' && !!error}
            value={written.words[index]}
            disabled={isLocked}
            maxLength={2000}
            rows={1}
            className='min-h-9'
            onChange={({ target }) =>
              onChange({
                ...written,
                words: written.words.with(index, target.value),
              })
            }
          />
        ),
      )}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}

function ImageField({
  projectId,
  content: { label, isLocked },
  written,
  onChange,
}: {
  projectId: string;
  content: ImageContent;
  written: WrittenImage;
  onChange: (written: WrittenImage) => void;
}) {
  const id = useId();
  const { imageUrl, imagePicker } = useProjectImages(projectId);
  const { assetId, alt } = written;

  return (
    <Field aria-labelledby={id} className='gap-2'>
      <FieldTitle id={id}>{label}</FieldTitle>
      <div className='flex items-center gap-3'>
        {assetId ? (
          <img
            src={imageUrl(assetId)}
            alt=''
            className='size-16 rounded-md border object-cover'
          />
        ) : (
          <span className='flex size-16 items-center justify-center rounded-md border text-muted-foreground'>
            <ImageIcon className='size-4' />
          </span>
        )}
        {!isLocked &&
          imagePicker({
            onPick: (picked) => onChange({ ...written, assetId: picked }),
            children: (
              <Button type='button' size='sm' variant='outline'>
                {assetId ? 'Replace image' : 'Choose image'}
              </Button>
            ),
          })}
      </div>
      {assetId && alt !== undefined && (
        <>
          <FieldLabel htmlFor={`${id}-alt`} className='sr-only'>
            Description of {label}
          </FieldLabel>
          <Input
            id={`${id}-alt`}
            value={alt}
            maxLength={500}
            placeholder='Describe it for people who can’t see it'
            onChange={({ target }) =>
              onChange({ ...written, alt: target.value })
            }
          />
        </>
      )}
    </Field>
  );
}

/** One place of a page, with what it says or shows. */
export function ContentField({
  projectId,
  content,
  written,
  error,
  onChange,
}: {
  projectId: string;
  content: PageContent;
  written: Written;
  error: string | undefined;
  onChange: (written: Written) => void;
}): ReactNode {
  if (content.kind === 'text' && written.kind === 'text') {
    return (
      <TextField
        content={content}
        written={written}
        error={error}
        onChange={onChange}
      />
    );
  }

  return content.kind === 'image' && written.kind === 'image' ? (
    <ImageField
      projectId={projectId}
      content={content}
      written={written}
      onChange={onChange}
    />
  ) : null;
}
