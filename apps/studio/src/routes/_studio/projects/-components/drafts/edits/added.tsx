import { useId } from 'react';

const addedKinds = [
  { key: 'components', label: 'Components' },
  { key: 'collections', label: 'Collections' },
  { key: 'variables', label: 'Variables' },
  { key: 'images', label: 'Images' },
  { key: 'actions', label: 'Done by plugins' },
] as const;

/** What else the draft has, which comes with whatever is accepted first. */
export function AddedWithEdits({
  title = 'New in the project with any of them',
  added,
  redirects = 0,
  redirectsWait = false,
}: {
  title?: string;
  added:
    | Partial<Record<(typeof addedKinds)[number]['key'], readonly string[]>>
    | undefined;
  /** How many redirects a new app comes with. */
  redirects?: number;
  /** Whether a page is left out, which they could lead to. */
  redirectsWait?: boolean;
}) {
  const heading = useId();
  const kinds = addedKinds.filter(({ key }) => added?.[key]?.length);

  if (!added || (kinds.length === 0 && redirects === 0)) {
    return null;
  }

  return (
    <section aria-labelledby={heading} className='space-y-1.5 text-xs'>
      <h2 id={heading} className='font-medium'>
        {title}
      </h2>
      <dl className='space-y-1'>
        {kinds.map(({ key, label }) => (
          <div key={key}>
            <dt className='inline text-muted-foreground'>{label}: </dt>
            <dd className='inline break-words'>{added[key]?.join(', ')}</dd>
          </div>
        ))}
        {redirects > 0 && (
          <div>
            <dt className='inline text-muted-foreground'>Redirects: </dt>
            <dd className='inline'>
              {redirects}
              {redirectsWait && ', once every page is added'}
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
