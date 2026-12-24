import type { ReactNode } from 'react';

/** A part of a plugin's page, under its title if it has one. */
export function PluginSection({
  title,
  children,
}: {
  title: string | undefined;
  children: ReactNode;
}) {
  return (
    <section className='space-y-3'>
      {title && <h3 className='text-sm font-semibold'>{title}</h3>}
      {children}
    </section>
  );
}
