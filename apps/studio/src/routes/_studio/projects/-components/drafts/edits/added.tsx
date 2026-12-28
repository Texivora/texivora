import type { AppEdits } from '../../../-utils/app-edits';

const addedKinds = [
  { key: 'components', label: 'Components' },
  { key: 'collections', label: 'Collections' },
  { key: 'variables', label: 'Variables' },
  { key: 'images', label: 'Images' },
] as const;

/** What else the draft has, which comes with whatever is accepted first. */
export function AddedWithEdits({
  title = 'New in the project with any of them',
  added,
  redirects = 0,
}: {
  title?: string;
  added: AppEdits['added'] | undefined;
  /** How many redirects a new app comes with. */
  redirects?: number;
}) {
  const kinds = addedKinds.filter(({ key }) => added?.[key].length);

  if (!added || (kinds.length === 0 && redirects === 0)) {
    return null;
  }

  return (
    <section aria-labelledby='added-heading' className='space-y-1.5 text-xs'>
      <h2 id='added-heading' className='font-medium'>
        {title}
      </h2>
      <dl className='space-y-1'>
        {kinds.map(({ key, label }) => (
          <div key={key}>
            <dt className='inline text-muted-foreground'>{label}: </dt>
            <dd className='inline break-words'>{added[key].join(', ')}</dd>
          </div>
        ))}
        {redirects > 0 && (
          <div>
            <dt className='inline text-muted-foreground'>Redirects: </dt>
            <dd className='inline'>{redirects}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
