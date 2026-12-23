import type { PropLink, ValueLink } from '@texivora/kernel';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import { type TokenView, useTokenViews } from './token-view';

/** Shows one prop or linked value as its name or a sample, everywhere. */
export function TokenViewControl({ token }: { token: PropLink | ValueLink }) {
  const { viewOf, setView } = useTokenViews();

  return (
    <div className='flex items-center justify-between gap-2 text-xs'>
      Show
      <SegmentedControl
        aria-label='Show as'
        value={viewOf(token)}
        onValueChange={(view) => setView(token, view as TokenView)}
      >
        <SegmentedControlItem value='name' className='w-auto px-2 text-xs'>
          Name
        </SegmentedControlItem>
        <SegmentedControlItem value='sample' className='w-auto px-2 text-xs'>
          Sample
        </SegmentedControlItem>
      </SegmentedControl>
    </div>
  );
}
