import type { IconNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { useIconDrawing } from '../../-hooks/icon-drawing';
import { iconTitle } from '../../-utils/icon-names';
import { PackIcon } from '../icons/drawing';
import { IconPicker } from '../icons/picker';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from './inspector-row';
import { InspectorSection, InspectorSectionTitle } from './inspector-section';

/** Which icon an icon element shows, and what it says to screen readers. */
export function IconInspector({
  node,
  disabled,
  onChange,
}: {
  node: IconNode;
  disabled: boolean;
  onChange: (node: IconNode) => void;
}) {
  const { drawing, missing } = useIconDrawing(node.icon);

  return (
    <InspectorSection>
      <InspectorSectionTitle>Icon</InspectorSectionTitle>
      <div className='flex items-center gap-2'>
        <div className='flex size-12 shrink-0 items-center justify-center rounded-md border'>
          {drawing && <PackIcon icon={drawing} className='size-6' />}
        </div>
        <IconPicker onPick={(icon) => onChange({ ...node, icon })}>
          <Button type='button' size='sm' variant='outline' disabled={disabled}>
            Change icon
          </Button>
        </IconPicker>
        <span className='min-w-0 truncate text-xs text-muted-foreground'>
          {iconTitle(node.icon.name)}
        </span>
      </div>
      {missing && (
        <p role='alert' className='text-xs text-destructive'>
          The pack this icon came from is not installed. Install it again or
          choose another icon before publishing.
        </p>
      )}
      <InspectorRow>
        <InspectorRowLabel>Label</InspectorRowLabel>
        <InspectorRowControl>
          <Input
            // Shows the document's label once it changes elsewhere.
            key={`${node.id} ${node.label}`}
            aria-label='Icon label'
            defaultValue={node.label}
            maxLength={200}
            disabled={disabled}
            className='h-8 text-xs'
            onBlur={(event) => {
              const label = event.target.value.trim();

              if (label !== node.label) {
                onChange({ ...node, label });
              }
            }}
          />
        </InspectorRowControl>
      </InspectorRow>
      <p className='text-xs text-muted-foreground'>
        For people who can’t see it. Leave it empty if the icon is only
        decoration.
      </p>
    </InspectorSection>
  );
}
