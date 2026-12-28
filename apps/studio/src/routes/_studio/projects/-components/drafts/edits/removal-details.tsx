import type { RemovedThing } from '../../../-utils/app-edits';
import { Change, ChangeLabel, Changes } from './changes';

const kinds = {
  page: 'Page',
  component: 'Component',
  collection: 'Collection',
  item: 'Item',
  variable: 'Variable',
  image: 'Image',
};

/** Which thing goes, and what goes with it. */
export function RemovalDetails({
  removal: { kind, address, items },
}: {
  removal: RemovedThing;
}) {
  return (
    <Changes>
      <Change>
        <ChangeLabel>Type</ChangeLabel>
        <dd>{kinds[kind]}</dd>
      </Change>
      {address && (
        <Change>
          <ChangeLabel>Address</ChangeLabel>
          <dd className='min-w-0 break-words'>{address}</dd>
        </Change>
      )}
      {items !== undefined && (
        <Change>
          <ChangeLabel>With it</ChangeLabel>
          <dd>{items === 1 ? '1 live item' : `${items} live items`}</dd>
        </Change>
      )}
    </Changes>
  );
}
