import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { CollectionField } from '@texivora/kernel';
import { Spinner } from '@texivora/ui/components/spinner';
import { useEffect, useRef } from 'react';
import { releasesUsingFieldQueryOptions } from '../../../-utils/collections';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** How many older releases of an app are named before the rest are counted. */
const namedReleases = 5;

function releaseNumbers(live: number | null, older: readonly number[]) {
  const named = [
    ...(live === null ? [] : [`${live} (live)`]),
    ...older.slice(0, namedReleases).map(String),
  ];
  const more = older.length - namedReleases;

  return more > 0
    ? `${named.join(', ')} and ${more} more`
    : new Intl.ListFormat('en').format(named);
}

/** The releases that will show a removed field as empty once it is erased. */
export function FieldReleases({
  collectionId,
  field,
}: {
  collectionId: string;
  field: CollectionField;
}) {
  const { projectId } = projectRoute.useParams();
  const { data, isError, isFetching } = useQuery(
    releasesUsingFieldQueryOptions(projectId, collectionId, field.id),
  );
  const list = useRef<HTMLDivElement>(null);
  // An earlier list may miss a release that went live since.
  const releases = isFetching || isError ? undefined : data;

  // The fields scroll, and what erasing does must be seen before it is done.
  useEffect(() => {
    if (!isFetching) {
      list.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [isFetching]);

  return (
    <div
      ref={list}
      role='status'
      className='mt-1.5 space-y-1 border-t pt-2 pb-1 text-muted-foreground'
    >
      {isFetching && (
        <p className='flex items-center gap-2'>
          <Spinner />
          Looking for releases that use it…
        </p>
      )}
      {isError && !isFetching && <p>Couldn’t check which releases use it.</p>}
      {releases && releases.apps.length > 0 && (
        <>
          <p className='text-foreground'>
            These releases use {field.name} and will read it as empty:
          </p>
          <ul className='space-y-0.5'>
            {releases.apps.map(({ partId, name, live, older }) => (
              <li key={partId}>
                {name}: release {releaseNumbers(live, older)}
              </li>
            ))}
          </ul>
        </>
      )}
      {releases && releases.apps.length === 0 && releases.unchecked === 0 && (
        <p>No release uses it.</p>
      )}
      {releases && releases.unchecked > 0 && (
        <p>
          {releases.unchecked === 1
            ? '1 other release couldn’t be checked.'
            : `${releases.unchecked} other releases couldn’t be checked.`}
        </p>
      )}
    </div>
  );
}
