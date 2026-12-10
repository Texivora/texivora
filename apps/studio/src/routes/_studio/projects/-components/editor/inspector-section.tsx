import type { ReactNode } from 'react';

/** A titled group of inspector rows. */
export function InspectorSection({
  title,
  label = title,
  children,
}: {
  title: string;
  /** The accessible name, when it differs from the title. */
  label?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={label} className='space-y-1 px-4 py-3'>
      <h3 className='pb-1 text-xs font-semibold'>{title}</h3>
      {children}
    </section>
  );
}
