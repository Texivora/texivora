/** What domains of one's own are for, also before there is a site to open. */
export function DomainsIntro({ published = true }: { published?: boolean }) {
  return (
    <p className='text-muted-foreground'>
      Open your site at a domain you own.
      {!published &&
        ' It is not published yet, and you can already connect one.'}
    </p>
  );
}
