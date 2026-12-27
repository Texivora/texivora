/** What redirects are for, and how to write one. */
export function RedirectsIntro() {
  return (
    <div className='space-y-1 text-muted-foreground'>
      <p>
        Keep old links working: send an address your site no longer has to a new
        one. Changes work right away.
      </p>
      <p>
        End both with <code>/*</code> to move everything below an address, such
        as <code>/blog/*</code> to <code>/posts/*</code>.
      </p>
    </div>
  );
}
