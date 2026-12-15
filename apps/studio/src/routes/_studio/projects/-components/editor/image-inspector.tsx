import { useParams } from '@tanstack/react-router';
import { type ImageNode, imageFit } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  RadioGroup,
  RadioGroupItem,
} from '@texivora/ui/components/radio-group';
import { Textarea } from '@texivora/ui/components/textarea';
import { useState } from 'react';
import { assetUrl } from '../../-utils/asset-files';
import { AssetPicker } from '../assets/picker';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from './inspector-row';
import { InspectorSection, InspectorSectionTitle } from './inspector-section';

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
  const { projectId } = useParams({ strict: false });
  const [picking, setPicking] = useState(false);

  return (
    <InspectorSection>
      <InspectorSectionTitle>Image</InspectorSectionTitle>
      {projectId && (
        <div className='flex items-center gap-2'>
          <div className='flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-[repeating-conic-gradient(var(--color-muted)_0_25%,transparent_0_50%)] bg-size-[8px_8px]'>
            <img
              src={assetUrl(projectId, node.assetId)}
              alt=''
              className='max-h-full max-w-full object-contain'
            />
          </div>
          <AssetPicker
            projectId={projectId}
            open={picking}
            onOpenChange={setPicking}
            onPick={(image) => {
              setPicking(false);
              onChange({ ...node, assetId: image.assetId });
            }}
          >
            <Button
              type='button'
              size='sm'
              variant='outline'
              disabled={disabled}
            >
              Replace image
            </Button>
          </AssetPicker>
        </div>
      )}
      <InspectorRow>
        <InspectorRowLabel>Fit</InspectorRowLabel>
        <InspectorRowControl>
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
        </InspectorRowControl>
      </InspectorRow>
      <Textarea
        aria-label='Alt text'
        placeholder='Describe the image for people who can’t see it'
        value={node.alt}
        maxLength={500}
        disabled={disabled}
        className='mt-1 min-h-16 text-sm'
        onChange={(event) => onChange({ ...node, alt: event.target.value })}
      />
      <p className='text-xs text-muted-foreground'>
        Leave it empty if the image is only decoration.
      </p>
    </InspectorSection>
  );
}
