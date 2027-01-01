import { getRouteApi } from '@tanstack/react-router';
import {
  ActionRow,
  ActionRowAction,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import { type ImageNode, imageFit } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  RadioGroup,
  RadioGroupItem,
} from '@texivora/ui/components/radio-group';
import { Textarea } from '@texivora/ui/components/textarea';
import { ImageIcon } from 'lucide-react';
import { useState } from 'react';
import { assetUrl } from '../../-utils/asset-files';
import { AssetPicker } from '../assets/picker';
import { InspectorSection, InspectorSectionTitle } from './inspector-section';
import { PlacedValueRow } from './links/placed-value';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

const fits = [
  { value: 'cover', label: 'Fill' },
  { value: 'contain', label: 'Fit' },
  { value: 'fill', label: 'Stretch' },
] as const;

/** Which library image an image element shows, how, and its alt text. */
export function ImageInspector({
  node,
  disabled,
  onChange,
}: {
  node: ImageNode;
  disabled: boolean;
  onChange: (node: ImageNode) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const [picking, setPicking] = useState(false);

  return (
    <InspectorSection>
      <InspectorSectionTitle>Image</InspectorSectionTitle>
      <div className='flex items-center gap-2'>
        <div className='flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-[repeating-conic-gradient(var(--color-muted)_0_25%,transparent_0_50%)] bg-size-[8px_8px]'>
          {node.assetId ? (
            <img
              src={assetUrl(projectId, node.assetId)}
              alt=''
              className='max-h-full max-w-full object-contain'
            />
          ) : (
            <ImageIcon className='size-5 text-muted-foreground' />
          )}
        </div>
        <AssetPicker
          open={picking}
          onOpenChange={setPicking}
          onPick={(image) => {
            setPicking(false);
            onChange({ ...node, assetId: image.assetId });
          }}
        >
          <Button type='button' size='sm' variant='outline' disabled={disabled}>
            {node.assetId ? 'Replace image' : 'Choose image'}
          </Button>
        </AssetPicker>
      </div>
      <PlacedValueRow
        place='image'
        title='From data'
        canUnlink={node.assetId !== undefined}
      >
        Nothing
      </PlacedValueRow>
      <ActionRow isSmall>
        <ActionRowTitle>Fit</ActionRowTitle>
        <ActionRowAction>
          <RadioGroup
            aria-label='Image fit'
            value={node.fit}
            disabled={disabled}
            className='grid w-full grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5'
            onValueChange={(value) => {
              const parsed = imageFit.safeParse(value);

              if (parsed.success) {
                onChange({ ...node, fit: parsed.data });
              }
            }}
          >
            {fits.map((fit) => (
              <RadioGroupItem
                key={fit.value}
                value={fit.value}
                aria-label={fit.label}
                className='h-7 cursor-pointer rounded text-xs data-[state=checked]:bg-background data-[state=checked]:shadow-sm'
              >
                {fit.label}
              </RadioGroupItem>
            ))}
          </RadioGroup>
        </ActionRowAction>
      </ActionRow>
      <AltText
        key={node.id}
        node={node}
        disabled={disabled}
        onChange={onChange}
      />
      <p className='text-xs text-muted-foreground'>
        Leave it empty if the image is only decoration.
      </p>
    </InspectorSection>
  );
}

/**
 * The alt text as typed. The document trims it, so a space typed between
 * words would vanish before the next word; the field keeps its own text
 * while that trims to the document's, and shows the document's once it
 * changes elsewhere, such as by undo.
 */
function AltText({
  node,
  disabled,
  onChange,
}: {
  node: ImageNode;
  disabled: boolean;
  onChange: (node: ImageNode) => void;
}) {
  const [text, setText] = useState(node.alt);

  return (
    <Textarea
      aria-label='Alt text'
      placeholder='Describe the image for people who can’t see it'
      value={text.trim() === node.alt ? text : node.alt}
      maxLength={500}
      disabled={disabled}
      className='mt-1 min-h-16 text-sm'
      onChange={(event) => {
        setText(event.target.value);
        onChange({ ...node, alt: event.target.value });
      }}
    />
  );
}
