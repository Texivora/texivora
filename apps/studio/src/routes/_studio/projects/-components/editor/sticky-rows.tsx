import type { PageDocument, PageNode } from '@texivora/kernel';
import { Switch } from '@texivora/ui/components/switch';
import { displayNumber } from '../../-utils/layers';
import { inputNumber } from '../../-utils/number-input';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from './inspector-row';
import { NumberInput } from './number-input';
import { useStickyRoom } from './sticky-room';

/** Keeps an element of a stack in view while its container scrolls past. */
export function StickyRows({
  node,
  document: page,
  onChange,
}: {
  node: PageNode;
  document: PageDocument;
  onChange: (node: PageNode) => void;
}) {
  const { sticky } = node;
  const hasRoom = useStickyRoom(node.id, page, Boolean(sticky));

  return (
    <>
      <InspectorRow>
        <InspectorRowLabel>Stay in view</InspectorRowLabel>
        <InspectorRowControl>
          <Switch
            aria-label='Stay in view'
            checked={Boolean(sticky)}
            onCheckedChange={(checked) => {
              const { sticky: _sticky, ...rest } = node;
              onChange(checked ? { ...rest, sticky: { top: 0 } } : rest);
            }}
          />
        </InspectorRowControl>
      </InspectorRow>
      {sticky && (
        <InspectorRow>
          <InspectorRowLabel>From top</InspectorRowLabel>
          <InspectorRowControl>
            <NumberInput
              aria-label='Distance from top'
              max={10000}
              value={displayNumber(sticky.top)}
              onChange={(event) => {
                const top = inputNumber(event.currentTarget);

                if (top !== undefined) {
                  onChange({ ...node, sticky: { top } });
                }
              }}
            />
          </InspectorRowControl>
        </InspectorRow>
      )}
      {sticky && !hasRoom && (
        <p role='status' className='pt-1 text-xs text-muted-foreground'>
          It can’t move yet: its container ends where it does. It needs taller
          content beside it or more below it.
        </p>
      )}
    </>
  );
}
